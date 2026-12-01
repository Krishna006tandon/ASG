import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import connectToDatabase from '@/lib/mongodb';
import Book from '@/models/Book';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

function normalizeBookImages(coverImages, coverImage) {
  const result = [];
  const seen = new Set();
  const candidates = Array.isArray(coverImages) ? coverImages : (coverImage ? [coverImage] : []);
  for (const img of candidates) {
    if (typeof img === 'string') {
      const trimmed = img.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  if (typeof coverImage === 'string' && coverImage.trim() && !seen.has(coverImage.trim())) {
    result.unshift(coverImage.trim());
  }
  return result;
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    await connectToDatabase();
    const books = await Book.find({}).sort({ createdAt: -1 }).lean();
    return NextResponse.json(books, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch books' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    await connectToDatabase();
    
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

    const normalizedImages = normalizeBookImages(coverImages, coverImage);

    const newBook = await Book.create({
      title,
      description,
      originalPrice: Number(originalPrice || 0),
      price: Number(price),
      hasPhysicalBook: Boolean(hasPhysicalBook),
      physicalPrice: Boolean(hasPhysicalBook) ? Number(physicalPrice || 0) : 0,
      shippingCost: Boolean(hasPhysicalBook) ? Number(shippingCost || 0) : 0,
      stock: Number(stock) || 0,
      ebookUrl: ebookUrl || '',
      coverImage: normalizedImages[0] || '',
      coverImages: normalizedImages
    });

    return NextResponse.json(newBook, { status: 201 });
  } catch (error) {
    console.error("Create Book Error:", error);
    return NextResponse.json({ error: 'Failed to create book' }, { status: 500 });
  }
}
