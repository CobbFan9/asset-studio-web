export async function rgbaToDataURLWeb(data: Uint8Array, width: number, height: number): Promise<string> {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;

    const imageData = new ImageData(
        new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) as ImageDataArray,
        width,
        height
    );

    ctx.putImageData(imageData, 0, 0);

    const blob = await canvas.convertToBlob({ type: "image/png" });

    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }

    const base64 = btoa(binary);

    return `data:image/png;base64,${base64}`;
}