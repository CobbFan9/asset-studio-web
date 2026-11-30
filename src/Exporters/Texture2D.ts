import { TextureFormat } from "../Enums/TextureFormat.js";
import { ResourceReader } from "../Util/ResourceReader.js";
import { GLTextureSettings } from "../Classes/GLTextureSettings.js";
import { StreamingInfo } from "../Classes/StreamingInfo.js";

import { decodeImage } from "./ImageDecoders/decode.js";

import { logger } from "../global.js";

export interface ExportTexture2DProps {
    m_Name: string;
    m_Width: number;
    m_Height: number;
    m_CompleteImageSize: number;
    m_TextureFormat: TextureFormat;
    m_MipMap: boolean;
    m_MipCount: number;
    m_TextureSettings: GLTextureSettings;
    m_ImageCount: number;
    m_PlatformBlob: Uint8Array;
    image_data: ResourceReader;
    m_StreamData: StreamingInfo;
}

export async function ExportTexture2D(m_Texture2D: ExportTexture2DProps): Promise<string | null> {
    logger.debug(`Starting export of ${m_Texture2D.m_Name}`);

    if (m_Texture2D.image_data.size === 0 || m_Texture2D.m_Width <= 0 || m_Texture2D.m_Height <= 0) {
        logger.error("Tried to decode an image with no image_data, or with no size...");
        return null;
    }

    const imageBlob = m_Texture2D.image_data.GetData();
    if (imageBlob === null) {
        logger.error("Could not read texture data from resS...");
        return null;
    }

    let outputImage: Uint8Array;
    let outputImageSuccess = false;

    if (m_Texture2D.m_TextureFormat === TextureFormat.RGBA32) {
        outputImage = imageBlob;
        outputImageSuccess = true;
    } else {
        outputImage = new Uint8Array(m_Texture2D.m_Width * m_Texture2D.m_Height * 4);
    }

    if (m_Texture2D.m_TextureFormat === TextureFormat.DXT1) {
        outputImageSuccess = ExportDXT1(imageBlob, outputImage, m_Texture2D.m_Width, m_Texture2D.m_Height);
    } else if (m_Texture2D.m_TextureFormat === TextureFormat.RGBA32) {
        // Do nothing, we handles this already
    } else if (m_Texture2D.m_TextureFormat === TextureFormat.DXT5) {
        outputImageSuccess = ExportDXT5(imageBlob, outputImage, m_Texture2D.m_Width, m_Texture2D.m_Height);
    } else if (m_Texture2D.m_TextureFormat === TextureFormat.BC7) {
        outputImageSuccess = ExportBC7(imageBlob, outputImage, m_Texture2D.m_Width, m_Texture2D.m_Height);
    } else if (m_Texture2D.m_TextureFormat === TextureFormat.RGB24) {
        outputImageSuccess = ExportRGB24(imageBlob, outputImage, m_Texture2D.m_Width, m_Texture2D.m_Height);
    } else {
        throw new Error(`Unknown image format ${m_Texture2D.m_TextureFormat}`);
    }

    if (!outputImageSuccess) {
        return null;
    }

    const width = m_Texture2D.m_Width;
    const height = m_Texture2D.m_Height;

    const rowSize = width * 4;
    const flipped = new Uint8Array(outputImage.length);

    for (let y = 0; y < height; y++) {
        const srcOffset = y * rowSize;
        const dstOffset = (height - 1 - y) * rowSize;

        flipped.set(
            outputImage.subarray(srcOffset, srcOffset + rowSize),
            dstOffset
        );
    }

    const pngData = await rgbaToDataURL(
        flipped,
        m_Texture2D.m_Width,
        m_Texture2D.m_Height,
    );

    return pngData;
}

async function rgbaToDataURL(data: Uint8Array, width: number, height: number): Promise<string> {
    if (typeof OffscreenCanvas !== "undefined" && typeof ImageData !== "undefined") {
        return await rgbaToDataURLWeb(data, width, height);
    } else if (typeof process !== "undefined" && process.versions?.node) {
        return await rgbaToDataURLNode(data, width, height);
    } else {
        throw new Error("Not running in supported environment");
    }
}

async function rgbaToDataURLWeb(data: Uint8Array, width: number, height: number): Promise<string> {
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

async function rgbaToDataURLNode(data: Uint8Array, width: number, height: number): Promise<string> {
    const { default: sharp } = await import("sharp");

    const png = await sharp(data, {
        raw: {
            width,
            height,
            channels: 4
        }
    })
        .png()
        .toBuffer();

    return `data:image/png;base64,${png.toString("base64")}`;
}

function ExportDXT1(input: Uint8Array, outputRef: Uint8Array, width: number, height: number): boolean {
    try {
        const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
        decodeBC1(view, width, height, outputRef);
        return true;
    } catch (err) {
        logger.error(`Failed to decode img: ${err}`);
        return false;
    }
}

function ExportDXT5(input: Uint8Array, outputRef: Uint8Array, width: number, height: number): boolean {
    try {
        const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
        decodeBC3(view, width, height, false, outputRef);
        return true;
    } catch (err) {
        logger.error(`Failed to decode img: ${err}`);

        return false;
    }
}

function ExportBC7(input: Uint8Array, outputRef: Uint8Array, width: number, height: number): boolean {
    try {
        decodeImage(input, 'BC7', { offset: 0, length: input.length, shape: { width: width, height: height } }, outputRef);
    } catch (err) {
        logger.error(`Failed to decode img: ${err}`);

        return false;
    }

    return true;
}

function ExportRGB24(input: Uint8Array, outputRef: Uint8Array, width: number, height: number): boolean {
    const pixelCount = width * height;

    for (let i = 0, j = 0; i < pixelCount; i++, j += 4) {
        const src = i * 3;

        outputRef[j] = input[src];
        outputRef[j + 1] = input[src + 1];
        outputRef[j + 2] = input[src + 2];
        outputRef[j + 3] = 255;
    }

    return true;
}

/*
    BC1 and BC3 decoding from https://github.com/kchapelier/decode-dxt (modified)
*/

function decodeBC1(imageData: DataView, width: number, height: number, rgba: Uint8Array): Uint8Array {
    var height_4 = Math.ceil(height / 4),
        width_4 = Math.ceil(width / 4),
        offset = 0,
        colorValues,
        colorIndices,
        colorIndex,
        pixelIndex,
        rgbaIndex,
        h,
        w,
        x,
        y;

    for (h = 0; h < height_4; h++) {
        for (w = 0; w < width_4; w++) {
            colorValues = interpolateColorValues(imageData.getUint16(offset, true), imageData.getUint16(offset + 2, true), true);
            colorIndices = imageData.getUint32(offset + 4, true);

            for (y = 0; y < 4; y++) {
                for (x = 0; x < 4; x++) {
                    pixelIndex = (3 - x) + (y * 4);
                    rgbaIndex = (h * 4 + 3 - y) * width * 4 + (w * 4 + x) * 4;
                    colorIndex = (colorIndices >> (2 * (15 - pixelIndex))) & 0x03;
                    rgba[rgbaIndex] = colorValues[colorIndex * 4];
                    rgba[rgbaIndex + 1] = colorValues[colorIndex * 4 + 1];
                    rgba[rgbaIndex + 2] = colorValues[colorIndex * 4 + 2];
                    rgba[rgbaIndex + 3] = colorValues[colorIndex * 4 + 3];
                }
            }

            offset += 8;
        }
    }

    return rgba;
}

function interpolateColorValues(
    firstVal: number,
    secondVal: number,
    isDxt1: boolean
): number[] {
    const r0 = Math.round(((firstVal >>> 11) & 31) * (255 / 31));
    const g0 = Math.round(((firstVal >>> 5) & 63) * (255 / 63));
    const b0 = Math.round((firstVal & 31) * (255 / 31));

    const r1 = Math.round(((secondVal >>> 11) & 31) * (255 / 31));
    const g1 = Math.round(((secondVal >>> 5) & 63) * (255 / 63));
    const b1 = Math.round((secondVal & 31) * (255 / 31));

    const colorValues = new Array<number>(16);

    colorValues[0] = r0;
    colorValues[1] = g0;
    colorValues[2] = b0;
    colorValues[3] = 255;

    colorValues[4] = r1;
    colorValues[5] = g1;
    colorValues[6] = b1;
    colorValues[7] = 255;

    if (isDxt1 && firstVal <= secondVal) {
        colorValues[8] = Math.round((r0 + r1) / 2);
        colorValues[9] = Math.round((g0 + g1) / 2);
        colorValues[10] = Math.round((b0 + b1) / 2);
        colorValues[11] = 255;

        colorValues[12] = 0;
        colorValues[13] = 0;
        colorValues[14] = 0;
        colorValues[15] = 0;
    } else {
        colorValues[8] = Math.round((r0 * 2 + r1) / 3);
        colorValues[9] = Math.round((g0 * 2 + g1) / 3);
        colorValues[10] = Math.round((b0 * 2 + b1) / 3);
        colorValues[11] = 255;

        colorValues[12] = Math.round((r0 + r1 * 2) / 3);
        colorValues[13] = Math.round((g0 + g1 * 2) / 3);
        colorValues[14] = Math.round((b0 + b1 * 2) / 3);
        colorValues[15] = 255;
    }

    return colorValues;
}

function lerp(v1: number, v2: number, r: number) {
    return v1 * (1 - r) + v2 * r;
};

function decodeBC3(imageData: DataView, width: number, height: number, premultiplied: boolean, rgba: Uint8Array) {
    var height_4 = Math.ceil(height / 4),
        width_4 = Math.ceil(width / 4),
        offset = 0,
        alphaValues,
        alphaIndices,
        alphaIndex,
        alphaValue,
        multiplier,
        colorValues,
        colorIndices,
        colorIndex,
        pixelIndex,
        rgbaIndex,
        h,
        w,
        x,
        y;

    for (h = 0; h < height_4; h++) {
        for (w = 0; w < width_4; w++) {
            alphaValues = interpolateAlphaValues(imageData.getUint8(offset), imageData.getUint8(offset + 1));
            alphaIndices = [
                imageData.getUint16(offset + 6, true),
                imageData.getUint16(offset + 4, true),
                imageData.getUint16(offset + 2, true)
            ];

            colorValues = interpolateColorValues(imageData.getUint16(offset + 8, true), imageData.getUint16(offset + 10, true), false);
            colorIndices = imageData.getUint32(offset + 12, true);

            for (y = 0; y < 4; y++) {
                for (x = 0; x < 4; x++) {
                    pixelIndex = (3 - x) + (y * 4);
                    rgbaIndex = (h * 4 + 3 - y) * width * 4 + (w * 4 + x) * 4;
                    colorIndex = (colorIndices >> (2 * (15 - pixelIndex))) & 0x03;
                    alphaIndex = getAlphaIndex(alphaIndices, pixelIndex);
                    alphaValue = alphaValues[alphaIndex];

                    multiplier = premultiplied ? 255 / alphaValue : 1;

                    rgba[rgbaIndex] = multiply(colorValues[colorIndex * 4], multiplier);
                    rgba[rgbaIndex + 1] = multiply(colorValues[colorIndex * 4 + 1], multiplier);
                    rgba[rgbaIndex + 2] = multiply(colorValues[colorIndex * 4 + 2], multiplier);
                    rgba[rgbaIndex + 3] = alphaValue
                }
            }

            offset += 16;
        }
    }

    return rgba;
};

function interpolateAlphaValues(firstVal: number, secondVal: number) {
    var alphaValues = [firstVal, secondVal];

    if (firstVal > secondVal) {
        alphaValues.push(
            Math.floor(lerp(firstVal, secondVal, 1 / 7)),
            Math.floor(lerp(firstVal, secondVal, 2 / 7)),
            Math.floor(lerp(firstVal, secondVal, 3 / 7)),
            Math.floor(lerp(firstVal, secondVal, 4 / 7)),
            Math.floor(lerp(firstVal, secondVal, 5 / 7)),
            Math.floor(lerp(firstVal, secondVal, 6 / 7))
        );
    } else {
        alphaValues.push(
            Math.floor(lerp(firstVal, secondVal, 1 / 5)),
            Math.floor(lerp(firstVal, secondVal, 2 / 5)),
            Math.floor(lerp(firstVal, secondVal, 3 / 5)),
            Math.floor(lerp(firstVal, secondVal, 4 / 5)),
            0,
            255
        );
    }

    return alphaValues;
};

function multiply(component: number, multiplier: number) {
    if (!isFinite(multiplier) || multiplier === 0) {
        return 0;
    }

    return Math.round(component * multiplier);
};

function getAlphaIndex(alphaIndices: number[], pixelIndex: number) {
    return extractBitsFromUin16Array(alphaIndices, (3 * (15 - pixelIndex)), 3);
};

function extractBitsFromUin16Array(array: number[], shift: number, length: number) {
    // sadly while javascript operates with doubles, it does all its binary operations on 32 bytes integers
    // so we have to get a bit dirty to do the bitshifting on the 48 bytes integer for the alpha values of DXT5

    var height = array.length,
        heightm1 = height - 1,
        width = 16,
        rowS = ((shift / width) | 0),
        rowE = (((shift + length - 1) / width) | 0),
        shiftS,
        shiftE,
        result;

    if (rowS === rowE) {
        // all the requested bits are contained in a single uint16
        shiftS = (shift % width);
        result = (array[heightm1 - rowS] >> shiftS) & (Math.pow(2, length) - 1);
    } else {
        // the requested bits are contained in two continuous uint16
        shiftS = (shift % width);
        shiftE = (width - shiftS);
        result = (array[heightm1 - rowS] >> shiftS) & (Math.pow(2, length) - 1);
        result += (array[heightm1 - rowE] & (Math.pow(2, length - shiftE) - 1)) << shiftE;
    }

    return result;
};