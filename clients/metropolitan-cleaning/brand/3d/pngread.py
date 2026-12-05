"""Minimal PNG reader (8-bit RGB/RGBA, non-interlaced) so tracing needs no PIL."""
import struct
import zlib

import numpy as np


def read_png(path):
    data = open(path, 'rb').read()
    pos, idat = 8, b''
    while pos < len(data):
        length, = struct.unpack('>I', data[pos:pos + 4])
        kind = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        if kind == b'IHDR':
            w, h, depth, ctype = struct.unpack('>IIBB', body[:10])
        elif kind == b'IDAT':
            idat += body
        pos += 12 + length
    assert depth == 8 and ctype in (2, 6)
    bpp = 4 if ctype == 6 else 3
    stride = w * bpp
    raw = zlib.decompress(idat)
    out = np.zeros((h, stride), np.uint8)
    prev = np.zeros(stride, np.int32)
    for r in range(h):
        ftype = raw[r * (stride + 1)]
        line = np.frombuffer(raw, np.uint8, stride, r * (stride + 1) + 1).astype(np.int32)
        if ftype == 0:
            cur = line
        elif ftype == 1:
            cur = line.reshape(w, bpp).cumsum(0).reshape(-1) & 255
        elif ftype == 2:
            cur = (line + prev) & 255
        else:
            # Average and Paeth depend on the reconstructed left pixel, so go pixel by pixel.
            cur = line.copy()
            ln, pv = cur.tolist(), prev.tolist()
            for i in range(stride):
                a = ln[i - bpp] if i >= bpp else 0
                b = pv[i]
                if ftype == 3:
                    ln[i] = (ln[i] + ((a + b) >> 1)) & 255
                else:
                    c = pv[i - bpp] if i >= bpp else 0
                    p = a + b - c
                    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                    pred = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                    ln[i] = (ln[i] + pred) & 255
            cur = np.array(ln, np.int32)
        out[r] = cur
        prev = cur
    img = out.reshape(h, w, bpp).astype(np.float32) / 255.0
    if bpp == 4:
        alpha = img[..., 3:4]
        img = img[..., :3] * alpha + (1.0 - alpha)  # composite over white
    return img
