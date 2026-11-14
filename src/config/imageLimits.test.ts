import { describe, it, expect } from 'vitest';
import {
  evaluateResolution,
  MIN_RESOLUTION_HARD_LIMIT,
  MIN_RESOLUTION_RECOMMENDED,
  RESOLUTION_ERROR_MESSAGE,
  RESOLUTION_WARNING_MESSAGE,
} from '../config/imageLimits';

describe('Image Limits & Resolution Validation', () => {
  it('defines correct thresholds in imageLimits.ts', () => {
    expect(MIN_RESOLUTION_HARD_LIMIT).toBe(200);
    expect(MIN_RESOLUTION_RECOMMENDED).toBe(800);
  });

  it('hard blocks only when the shorter side is under 200px', () => {
    const res1 = evaluateResolution(199);
    expect(res1.status).toBe('error');
    expect(res1.message).toBe(RESOLUTION_ERROR_MESSAGE);
    expect(res1.message).toBe('This image is too small to read. Please use a clearer photo.');

    const res2 = evaluateResolution(50);
    expect(res2.status).toBe('error');
    expect(res2.message).toBe(RESOLUTION_ERROR_MESSAGE);
  });

  it('warns (does not error) between 200px and 800px on the shorter side', () => {
    const resExact200 = evaluateResolution(200);
    expect(resExact200.status).toBe('warning');
    expect(resExact200.message).toBe(RESOLUTION_WARNING_MESSAGE);
    expect(resExact200.message).toBe(
      'Low resolution, text may be misread. Use a closer, sharper photo for better results.'
    );

    const resMid = evaluateResolution(480);
    expect(resMid.status).toBe('warning');
    expect(resMid.message).toBe(RESOLUTION_WARNING_MESSAGE);

    const res799 = evaluateResolution(799);
    expect(res799.status).toBe('warning');
    expect(res799.message).toBe(RESOLUTION_WARNING_MESSAGE);
  });

  it('passes cleanly with no message at 800px and above', () => {
    const resExact800 = evaluateResolution(800);
    expect(resExact800.status).toBe('ok');
    expect(resExact800.message).toBeNull();

    const resFullHd = evaluateResolution(1080);
    expect(resFullHd.status).toBe('ok');
    expect(resFullHd.message).toBeNull();

    const res4k = evaluateResolution(2160);
    expect(res4k.status).toBe('ok');
    expect(res4k.message).toBeNull();
  });
});

