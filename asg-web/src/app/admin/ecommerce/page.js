"use client";

import { useState, useEffect, useRef } from 'react';
import styles from './ecommerce.module.css';

import { upload } from '@vercel/blob/client';
import { getBookCoverUrl, getBookThumbnails } from '@/lib/imageHelper';
import { authFetch } from '@/lib/clientAuth';
import ReadMoreText from '@/components/ReadMoreText';

export default function EcommerceSettings() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [price, setPrice] = useState('');
  const [physicalPrice, setPhysicalPrice] = useState('');
  const [shippingCost, setShippingCost] = useState('');
  const [stock, setStock] = useState('');
  const [hasPhysicalBook, setHasPhysicalBook] = useState(false);
  const [file, setFile] = useState(null);
  const [thumbnails, setThumbnails] = useState([]); // [{ id, url, file, previewUrl }]
  const [thumbnailUrlInput, setThumbnailUrlInput] = useState('');
  const thumbInputRef = useRef(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null); // Track item being edited
  const [previewUrl, setPreviewUrl] = useState(null); // Track PDF preview URL

  useEffect(() => {
    fetchBooks();
  }, []);

  const fetchBooks = async () => {
    try {
      const res = await authFetch('/api/admin/books');
      if (!res.ok) throw new Error('Failed to fetch catalog');
      const data = await res.json();
      setBooks(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleThumbnailChange = (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length > 0) {
      const added = selectedFiles.map((selected, idx) => ({
        id: `local-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        url: '',
        file: selected,
        previewUrl: URL.createObjectURL(selected),
      }));
      setThumbnails((prev) => [...prev, ...added]);
    }
    if (thumbInputRef.current) {
      thumbInputRef.current.value = '';
    }
  };

  const handleAddThumbnailUrl = () => {
    const trimmed = thumbnailUrlInput.trim();
    if (!trimmed) return;
    setThumbnails((prev) => [
      ...prev,
      {
        id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        url: trimmed,
        file: null,
        previewUrl: trimmed,
      },
    ]);
    setThumbnailUrlInput('');
  };

  const handleRemoveThumbnail = (id) => {
    setThumbnails((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.file && target.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((t) => t.id !== id);
    });
  };

  const handleMoveThumbnail = (index, direction) => {
    setThumbnails((prev) => {
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(index, 1);
      updated.splice(targetIdx, 0, moved);
      return updated;
    });
  };

  const handleSetMainThumbnail = (index) => {
    if (index === 0) return;
    setThumbnails((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const updated = [...prev];
      const [picked] = updated.splice(index, 1);
      updated.unshift(picked);
      return updated;
    });
  };

  const handleEditClick = (book) => {
    setEditingId(book._id);
    setTitle(book.title);
    setDescription(book.description);
    setOriginalPrice(book.originalPrice || '');
    setPrice(book.price);
    setHasPhysicalBook(Boolean(book.hasPhysicalBook));
    setPhysicalPrice(book.physicalPrice || '');
    setShippingCost(book.shippingCost || '');
    setStock(book.stock);
    setFile(null); // Force them to keep existing file if not re-uploading
    const existingThumbs = getBookThumbnails(book).map((url, idx) => ({
      id: `existing-${idx}-${Date.now()}`,
      url,
      file: null,
      previewUrl: url,
    }));
    setThumbnails(existingThumbs);
    setThumbnailUrlInput('');
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setOriginalPrice('');
    setPrice('');
    setHasPhysicalBook(false);
    setPhysicalPrice('');
    setShippingCost('');
    setStock('');
    setFile(null);
    setThumbnails((prev) => {
      prev.forEach((t) => {
        if (t?.file && t.previewUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(t.previewUrl);
        }
      });
      return [];
    });
    setThumbnailUrlInput('');
    if (thumbInputRef.current) {
      thumbInputRef.current.value = '';
    }
  };

  const uploadSingleThumbnail = async (imageFile) => {
    try {
      const form = new FormData();
      form.append('file', imageFile);
      const upRes = await authFetch('/api/admin/books/upload', {
        method: 'POST',
        body: form
      });
      if (upRes.ok) {
        const upData = await upRes.json();
        if (upData.url) {
          return upData.url;
        }
      }
      throw new Error('Upload endpoint fallback');
    } catch (upErr) {
      console.warn('Server upload failed, attempting client upload:', upErr);
      try {
        const cleanThumbName = imageFile.name.split('.')[0].replace(/[^a-zA-Z0-9]/g, '_');
        const ext = imageFile.name.split('.').pop() || 'png';
        const safeThumbName = `thumb-${cleanThumbName}-${Date.now()}.${ext}`;

        const thumbBlob = await upload(safeThumbName, imageFile, {
          access: 'private',
          handleUploadUrl: '/api/upload',
        });
        return thumbBlob.url;
      } catch (blobErr) {
        console.error('All upload methods failed:', blobErr);
        return '';
      }
    }
  };

  const handleAddBook = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    try {
      let ebookUrl = '';

      // If a file is selected, upload it to Vercel Blob first
      if (file) {
        // Extremely strict sanitization: keep only alphanumeric characters, remove all dots/spaces/symbols, and append .pdf
        const cleanName = file.name.split('.')[0].replace(/[^a-zA-Z0-9]/g, '_');
        const safeName = `${cleanName}-${Date.now()}.pdf`;
        
        const newBlob = await upload(safeName, file, {
          access: 'private',
          handleUploadUrl: '/api/upload',
        });
        ebookUrl = newBlob.url;
      }

      // Upload all pending local thumbnail files and preserve thumbnail order
      const finalCoverImages = [];
      for (const item of thumbnails) {
        if (item.file) {
          const uploadedUrl = await uploadSingleThumbnail(item.file);
          if (uploadedUrl) finalCoverImages.push(uploadedUrl);
        } else if (item.url && item.url.trim()) {
          finalCoverImages.push(item.url.trim());
        }
      }

      // Include any URL left in the input box if admin didn't click "+ Add URL"
      if (thumbnailUrlInput.trim()) {
        finalCoverImages.push(thumbnailUrlInput.trim());
      }

      const payload = {
        title,
        description,
        originalPrice,
        price,
        hasPhysicalBook,
        physicalPrice: hasPhysicalBook ? physicalPrice : 0,
        shippingCost: hasPhysicalBook ? shippingCost : 0,
        stock,
        ebookUrl,
        coverImage: finalCoverImages[0] || '',
        coverImages: finalCoverImages
      };

      const url = editingId ? `/api/admin/books/${editingId}` : '/api/admin/books';
      const method = editingId ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) throw new Error(editingId ? 'Failed to update book' : 'Failed to add book');
      
      // Reset form
      handleCancelEdit();
      e.target.reset();
      
      // Refresh catalog
      fetchBooks();
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this item?')) return;
    
    try {
      const res = await authFetch(`/api/admin/books/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete book');
      if (editingId === id) handleCancelEdit();
      fetchBooks();
    } catch (err) {
      alert(err.message);
    }
  };

  if (loading) return <div className={styles.container}><h2>Loading E-Commerce catalog...</h2></div>;
  if (error) return <div className={styles.container}><h2>Error: {error}</h2></div>;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1>E-Commerce Catalog</h1>
        <p>Manage your professional literature, books, and digital products.</p>
      </div>

      <div className={styles.grid}>
        {/* Left Side: Add New Book */}
        <div className={styles.card}>
          <h2>{editingId ? 'Edit Item' : 'Add New Item'}</h2>
          <form onSubmit={handleAddBook} className={styles.form}>
            <div className={styles.inputGroup}>
              <label>Title / Name</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            
            <div className={styles.inputGroup}>
              <label>Description</label>
              <textarea rows="3" value={description} onChange={(e) => setDescription(e.target.value)} required></textarea>
            </div>
            
            <div className={styles.row}>
              <div className={styles.inputGroup}>
                <label>Original Price (₹)</label>
                <input type="number" min="0" value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value)} placeholder="e.g. 1500 (optional)" />
              </div>
              <div className={styles.inputGroup}>
                <label>E-Book Selling Price (₹)</label>
                <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required />
              </div>
              <div className={styles.inputGroup}>
                <label>Stock Count</label>
                <input type="number" min="0" value={stock} onChange={(e) => setStock(e.target.value)} required />
              </div>
            </div>

            <div className={styles.inputGroup} style={{ background: '#F8FAFC', padding: '0.85rem', borderRadius: '8px', border: '1px solid #E2E8F0', marginBottom: '1rem' }}>
              <label style={{ fontWeight: 600, color: '#1E293B', marginBottom: '0.5rem', display: 'block' }}>
                Physical Paperback Book Available?
              </label>
              <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 500, fontSize: '0.9rem' }}>
                  <input
                    type="radio"
                    name="hasPhysicalBook"
                    value="yes"
                    checked={hasPhysicalBook === true}
                    onChange={() => setHasPhysicalBook(true)}
                  />
                  <span>Yes (Physical Paperback + E-Book)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 500, fontSize: '0.9rem' }}>
                  <input
                    type="radio"
                    name="hasPhysicalBook"
                    value="no"
                    checked={hasPhysicalBook === false}
                    onChange={() => {
                      setHasPhysicalBook(false);
                      setPhysicalPrice('');
                      setShippingCost('');
                    }}
                  />
                  <span>No (Digital E-Book Only)</span>
                </label>
              </div>
            </div>

            {hasPhysicalBook && (
              <div className={styles.row}>
                <div className={styles.inputGroup}>
                  <label>Physical Upgrade Price (₹)</label>
                  <input type="number" min="0" value={physicalPrice} onChange={(e) => setPhysicalPrice(e.target.value)} placeholder="e.g. 299" required={hasPhysicalBook} />
                </div>
                <div className={styles.inputGroup}>
                  <label>Shipping Cost (₹)</label>
                  <input type="number" min="0" value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} placeholder="e.g. 50" />
                </div>
              </div>
            )}

            <div className={styles.inputGroup}>
              <label>
                Book Thumbnails / Cover Images ({thumbnails.length}) {editingId && '(Leave as-is to keep existing)'}
              </label>

              {/* Upload Multiple Files + Add URL */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', background: '#F8FAFC', padding: '0.85rem', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    ref={thumbInputRef}
                    type="file"
                    multiple
                    accept="image/png, image/jpeg, image/webp, image/jpg"
                    onChange={handleThumbnailChange}
                    style={{ flex: 1, minWidth: '180px' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="url"
                    placeholder="Or paste image URL (https://...) and click Add"
                    value={thumbnailUrlInput}
                    onChange={(e) => setThumbnailUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddThumbnailUrl();
                      }
                    }}
                    style={{ fontSize: '0.85rem', padding: '0.45rem 0.6rem', flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={handleAddThumbnailUrl}
                    className="btn-secondary"
                    style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
                  >
                    + Add URL
                  </button>
                </div>

                {/* Preview Grid */}
                {thumbnails.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: '0.65rem', marginTop: '0.25rem' }}>
                    {thumbnails.map((thumb, idx) => (
                      <div
                        key={thumb.id}
                        style={{
                          position: 'relative',
                          borderRadius: '8px',
                          border: idx === 0 ? '2px solid #7942B5' : '1px solid #D1D5DB',
                          background: '#FFFFFF',
                          padding: '0.3rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.25rem'
                        }}
                      >
                        <div style={{ position: 'relative', width: '100%', height: '100px', borderRadius: '5px', overflow: 'hidden', background: '#F9FAFB' }}>
                          <img
                            src={getBookCoverUrl(thumb.previewUrl)}
                            alt={`Thumbnail ${idx + 1}`}
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                          />
                          {idx === 0 && (
                            <span style={{
                              position: 'absolute', bottom: 3, left: 3,
                              background: '#7942B5', color: 'white',
                              fontSize: '0.6rem', fontWeight: 700, padding: '1px 5px', borderRadius: '4px'
                            }}>
                              Main Cover
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveThumbnail(thumb.id)}
                            style={{
                              position: 'absolute', top: 3, right: 3,
                              background: 'rgba(0,0,0,0.7)', color: 'white',
                              border: 'none', borderRadius: '50%', width: '18px', height: '18px',
                              fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}
                            title="Remove thumbnail"
                          >
                            &times;
                          </button>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.2rem' }}>
                          <button
                            type="button"
                            onClick={() => handleMoveThumbnail(idx, -1)}
                            disabled={idx === 0}
                            title="Move left"
                            style={{
                              flex: 1, fontSize: '0.72rem', padding: '0.15rem', borderRadius: '4px',
                              border: '1px solid #E5E7EB', background: idx === 0 ? '#F3F4F6' : '#FFFFFF',
                              cursor: idx === 0 ? 'not-allowed' : 'pointer', opacity: idx === 0 ? 0.45 : 1
                            }}
                          >
                            ←
                          </button>
                          {idx !== 0 && (
                            <button
                              type="button"
                              onClick={() => handleSetMainThumbnail(idx)}
                              title="Set as Main Cover"
                              style={{
                                fontSize: '0.65rem', padding: '0.15rem 0.3rem', borderRadius: '4px',
                                border: '1px solid #DDD6FE', background: '#F5F3FF', color: '#6D28D9',
                                fontWeight: 700, cursor: 'pointer'
                              }}
                            >
                              Main
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleMoveThumbnail(idx, 1)}
                            disabled={idx === thumbnails.length - 1}
                            title="Move right"
                            style={{
                              flex: 1, fontSize: '0.72rem', padding: '0.15rem', borderRadius: '4px',
                              border: '1px solid #E5E7EB', background: idx === thumbnails.length - 1 ? '#F3F4F6' : '#FFFFFF',
                              cursor: idx === thumbnails.length - 1 ? 'not-allowed' : 'pointer', opacity: idx === thumbnails.length - 1 ? 0.45 : 1
                            }}
                          >
                            →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ padding: '0.6rem', borderRadius: '6px', background: '#F3F4F6', border: '1px dashed #D1D5DB', color: '#6B7280', fontSize: '0.8rem', textAlign: 'center' }}>
                    No thumbnails added yet. Select one or multiple images (front cover, back cover, sample pages).
                  </div>
                )}
              </div>
              <small style={{ color: '#6B7280' }}>Recommended: portrait aspect ratio (JPG, PNG, WebP). You can upload multiple images at once or add more sequentially.</small>
            </div>

            <div className={styles.inputGroup}>
              <label>Upload E-Book PDF {editingId && '(Optional: Leave empty to keep existing)'}</label>
              <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0])} required={!editingId} />
              <small style={{color: '#6B7280'}}>Hosted securely on Vercel Blob.</small>
            </div>
            
            <div style={{display: 'flex', gap: '1rem'}}>
              <button type="submit" className={`btn-primary ${styles.submitBtn}`} disabled={isSubmitting} style={{flex: 1}}>
                {isSubmitting ? 'Saving...' : (editingId ? 'Update Item' : 'Publish to Store')}
              </button>
              {editingId && (
                <button type="button" onClick={handleCancelEdit} className="btn-secondary" style={{flex: 1}}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Right Side: Current Inventory Table */}
        <div className={`${styles.card} ${styles.inventoryCard}`}>
          <h2>Current Inventory</h2>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Book Details</th>
                  <th>E-Book Pricing</th>
                  <th>Physical Pricing</th>
                  <th>Stock</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {books.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{textAlign: 'center', padding: '1rem'}}>No items in your store yet.</td>
                  </tr>
                ) : (
                  books.map(book => {
                    const bookThumbs = getBookThumbnails(book);
                    return (
                    <tr key={book._id}>
                      <td style={{maxWidth: '280px'}}>
                        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                          {bookThumbs.length > 0 ? (
                            <div style={{ position: 'relative', flexShrink: 0 }}>
                              <img 
                                src={getBookCoverUrl(bookThumbs[0])} 
                                alt={book.title} 
                                style={{ width: '42px', height: '56px', objectFit: 'contain', background: '#F9FAFB', borderRadius: '4px', border: '1px solid #E5E7EB', display: 'block' }} 
                              />
                              {bookThumbs.length > 1 && (
                                <span style={{
                                  position: 'absolute', bottom: -4, right: -4,
                                  background: '#7942B5', color: 'white',
                                  fontSize: '0.62rem', fontWeight: 700, padding: '1px 4px',
                                  borderRadius: '999px', border: '1px solid white'
                                }}>
                                  +{bookThumbs.length - 1}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div style={{ width: '42px', height: '56px', background: '#F3F4F6', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', fontSize: '0.65rem', fontWeight: 'bold', flexShrink: 0, textAlign: 'center', lineHeight: '1.2', padding: '2px' }}>
                              No Cover
                            </div>
                          )}
                          <div style={{ overflow: 'hidden', minWidth: 0 }}>
                            <div style={{fontWeight: 600, color: '#111827'}}>{book.title}</div>
                            <ReadMoreText
                              text={book.description}
                              lines={2}
                              style={{ fontSize: '0.8rem', color: '#6B7280', maxWidth: '210px', marginBottom: '0.25rem' }}
                            />
                            {book.ebookUrl && (
                              <button 
                                type="button"
                                onClick={() => setPreviewUrl(book.ebookUrl)}
                                style={{fontSize: '0.75rem', color: '#4F46E5', background: 'none', border: 'none', padding: 0, display: 'inline-block', cursor: 'pointer', textDecoration: 'underline'}}
                              >
                                📄 Preview PDF
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        {book.originalPrice > book.price && (
                          <span style={{textDecoration: 'line-through', color: '#9CA3AF', fontSize: '0.85rem', marginRight: '0.5rem'}}>
                            ₹{book.originalPrice}
                          </span>
                        )}
                        <span style={{fontWeight: 500}}>₹{book.price}</span>
                      </td>
                      <td>
                        {book.hasPhysicalBook ? (
                          <>
                            <div style={{fontWeight: 500, color: '#047857'}}>₹{book.physicalPrice || 0}</div>
                            <div style={{fontSize: '0.8rem', color: '#6B7280'}}>+ ₹{book.shippingCost || 0} shipping</div>
                            <span style={{ display: 'inline-block', fontSize: '0.7rem', padding: '1px 6px', background: '#DCFCE7', color: '#166534', borderRadius: '4px', fontWeight: 600, marginTop: '3px' }}>
                              📦 Physical Available
                            </span>
                          </>
                        ) : (
                          <span style={{ display: 'inline-block', fontSize: '0.75rem', padding: '2px 8px', background: '#F3F4F6', color: '#4B5563', borderRadius: '4px', fontWeight: 500 }}>
                            📄 Digital Only
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={book.stock > 0 ? styles.inStock : styles.outOfStock}>
                          {book.stock}
                        </span>
                      </td>
                      <td style={{display: 'flex', gap: '0.5rem'}}>
                        <button 
                          className="btn-secondary"
                          style={{padding: '0.25rem 0.75rem', fontSize: '0.85rem'}}
                          onClick={() => handleEditClick(book)}
                        >
                          Edit
                        </button>
                        <button 
                          className={styles.deleteBtn}
                          style={{padding: '0.25rem 0.75rem', fontSize: '0.85rem'}}
                          onClick={() => handleDelete(book._id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* PDF Preview Modal */}
      {previewUrl && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1000,
          display: 'flex', flexDirection: 'column', padding: '2rem'
        }}>
          <div style={{display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem'}}>
            <button 
              onClick={() => setPreviewUrl(null)}
              style={{background: 'white', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold'}}
            >
              Close Preview
            </button>
          </div>
          <iframe 
            src={`/api/admin/books/preview?url=${encodeURIComponent(previewUrl)}`} 
            style={{width: '100%', flex: 1, border: 'none', backgroundColor: 'white', borderRadius: '8px'}}
            title="PDF Preview"
          />
        </div>
      )}
    </div>
  );
}
