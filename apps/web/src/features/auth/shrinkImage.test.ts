import { afterEach, describe, expect, it, vi } from 'vitest';
import { shrinkImage } from './shrinkImage.ts';

function stubImage(width: number, height: number) {
  const bitmap = { width, height, close: vi.fn() };
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
  return bitmap;
}

function stubCanvas(blob: Blob | null) {
  const context = { drawImage: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as never,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
    (callback) => callback(blob),
  );
  return context;
}

const photo = () => new File(['x'], 'me.jpg', { type: 'image/jpeg' });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('shrinkImage', () => {
  it('crops the centre square and shrinks it to 512 pixels', async () => {
    const bitmap = stubImage(2000, 1000);
    const context = stubCanvas(new Blob(['x'], { type: 'image/webp' }));

    const result = await shrinkImage(photo());

    expect(context.drawImage).toHaveBeenCalledWith(
      bitmap,
      500,
      0,
      1000,
      1000,
      0,
      0,
      512,
      512,
    );
    expect(result.type).toBe('image/webp');
    expect(result.name).toBe('avatar');
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it('does not enlarge a small image', async () => {
    const bitmap = stubImage(300, 200);
    const context = stubCanvas(new Blob(['x'], { type: 'image/webp' }));

    await shrinkImage(photo());

    expect(context.drawImage).toHaveBeenCalledWith(
      bitmap,
      50,
      0,
      200,
      200,
      0,
      0,
      200,
      200,
    );
  });

  it('fails when the file cannot be read as an image', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockRejectedValue(new Error('bad image')),
    );

    await expect(shrinkImage(photo())).rejects.toThrow('bad image');
  });

  it('fails and frees the image when the browser returns no data', async () => {
    const bitmap = stubImage(800, 800);
    stubCanvas(null);

    await expect(shrinkImage(photo())).rejects.toThrow('canvas_empty');
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });
});
