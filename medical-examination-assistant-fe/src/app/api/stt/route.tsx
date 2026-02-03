import { NextRequest, NextResponse } from 'next/server';

/**
 * Main API Handler - Proxies STT request to Backend (Offline Mode)
 */
export async function POST(req: NextRequest) {
    const formData = await req.formData();
    const file = formData.get('file') as Blob;

    if (!file) {
        return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
    }

    try {
        console.log(`📡 Proxying STT request to Backend... Size: ${file.size}`);

        // Construct backend URL (Docker internal network or localhost)
        // Since this runs on server-side (Next.js container), we use the internal docker DNS 'backend'
        const backendUrl = process.env.BACKEND_INTERNAL_URL || 'http://backend:4000';
        
        const backendFormData = new FormData();
        backendFormData.append('file', file);

        const response = await fetch(`${backendUrl}/stt`, {
            method: 'POST',
            body: backendFormData,
            // Important: Do not set Content-Type header manually for FormData, fetch does it automatically
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Backend error: ${response.status} - ${errorText}`);
        }

        const data = await response.json();
        console.log('✅ Backend STT success');

        return NextResponse.json(data);

    } catch (error) {
        console.error('❌ STT Proxy Error:', error);
        return NextResponse.json(
            { error: "Lỗi kết nối Backend", details: String(error) },
            { status: 500 }
        );
    }
}

/**
 * Health check
 */
export async function GET() {
    return NextResponse.json({
        status: 'ok',
        mode: 'offline_proxy',
        backend: process.env.BACKEND_INTERNAL_URL || 'http://backend:4000'
    });
}