import { describe, expect, it } from 'vitest';
import { fitWithin, PHOTO_MAX_EDGE } from '@/lib/image-resize';

describe('Photo shrinking', () => {
  it('shrinks a big portrait photo so its longest side is 1600', () => {
    expect(fitWithin(3024, 4032, PHOTO_MAX_EDGE)).toEqual({ width: 1200, height: 1600 });
  });
  it('shrinks a big landscape photo', () => { expect(fitWithin(4000, 3000, PHOTO_MAX_EDGE)).toEqual({ width: 1600, height: 1200 }); });
  it('never enlarges a small photo', () => { expect(fitWithin(800, 600, PHOTO_MAX_EDGE)).toEqual({ width: 800, height: 600 }); });
  it('never returns a zero size', () => { expect(fitWithin(1, 100000, PHOTO_MAX_EDGE)).toEqual({ width: 1, height: 1600 }); });
});
