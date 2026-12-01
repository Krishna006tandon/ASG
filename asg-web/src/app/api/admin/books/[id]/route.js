import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import connectToDatabase from '@/lib/mongodb';
import Book from '@/models/Book';

export async function DELETE(req, { params }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    await connectToDatabase();
    const { id } = await params;

    const deletedBook = await Book.findByIdAndDelete(id);

    if (!deletedBook) {
      return NextResponse.json({ error: 'Book not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Book deleted successfully' }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete book' }, { status: 500 });
  }
}

import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

export async function PUT(req, { params }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    await connectToDatabase();
    const { id } = await params;
    
    const data = await req.json();
    const {
      title,
      description,
      originalPrice,
      price,
      stock,
      hasPhysicalBook,
      physicalPrice,
      shippingCost,
      ebookUrl,
      coverImage,
      coverImages
    } = data;

    if (!title || !description || !price) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const updateData = {
      title,
      description,
      originalPrice: Number(originalPrice || 0),
      price: Number(price),
      hasPhysicalBook: Boolean(hasPhysicalBook),
      physicalPrice: Boolean(hasPhysicalBook) ? Number(physicalPrice || 0) : 0,
      shippingCost: Boolean(hasPhysicalBook) ? Number(shippingCost || 0) : 0,
      stock: Number(stock) || 0,
    };
    
    if (ebookUrl) {
      updateData.ebookUrl = ebookUrl;
    }

    if (Array.isArray(coverImages)) {
      const normalizedImages = [];
      const seen = new Set();
      for (const img of coverImages) {
        if (typeof img === 'string') {
          const trimmed = img.trim();
          if (trimmed && !seen.has(trimmed)) {
            seen.add(trimmed);
            normalizedImages.push(trimmed);
          }
        }
      }
      updateData.coverImages = normalizedImages;
      updateData.coverImage = normalizedImages[0] || '';
    } else if (coverImage !== undefined) {
      const trimmed = typeof coverImage === 'string' ? coverImage.trim() : '';
      updateData.coverImage = trimmed;
      updateData.coverImages = trimmed ? [trimmed] : [];
    }

    const updatedBook = await Book.findByIdAndUpdate(id, updateData, { new: true });

    if (!updatedBook) {
      return NextResponse.json({ error: 'Book not found' }, { status: 404 });
    }

    return NextResponse.json(updatedBook, { status: 200 });
  } catch (error) {
    console.error("Update Book Error:", error);
    return NextResponse.json({ error: 'Failed to update book' }, { status: 500 });
  }
}
