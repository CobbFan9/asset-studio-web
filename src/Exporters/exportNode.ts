import sharp from "sharp";

export async function rgbaToDataURLNode(data: Uint8Array, width: number, height: number,): Promise<string> {
    const png = await sharp(data, {
        raw: {
            width,
            height,
            channels: 4,
        },
    })
        .png()
        .toBuffer();

    return `data:image/png;base64,${png.toString("base64")}`;
}