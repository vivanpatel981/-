import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GLYPHINK_SHARE_URL,
  buildGlyphinkShareText,
  getGlyphinkShareUrl,
  getShareToastMessage,
  makeSafeShareFilename,
  shareGlyphinkContent,
} from './share-image';

test('buildGlyphinkShareText uses exact copy with placeholder fallback and live URL override', () => {
  assert.equal(getGlyphinkShareUrl(), DEFAULT_GLYPHINK_SHARE_URL);
  assert.equal(
    buildGlyphinkShareText(),
    'check out this image (Made by Glyphink, try it https://glyphink.pages.dev)'
  );
  assert.equal(
    buildGlyphinkShareText('https://glyphink.example.com/'),
    'check out this image (Made by Glyphink, try it https://glyphink.example.com)'
  );
});

test('shareGlyphinkContent shares image file with text when supported', async () => {
  let received: ShareData | null = null;
  const fakeFile = new File(['png'], 'glyphink-test.png', { type: 'image/png' });
  const result = await shareGlyphinkContent(
    { file: fakeFile, title: 'Glyphink', shareUrl: 'https://glyphink.app' },
    {
      canShare: () => true,
      share: async (data) => {
        received = data;
      },
    }
  );
  assert.equal(result.method, 'file');
  assert.equal(received?.files?.length, 1);
  assert.equal(
    received?.text,
    'check out this image (Made by Glyphink, try it https://glyphink.app)'
  );
});

test('shareGlyphinkContent falls back to text+link share when file sharing is unsupported or fails', async () => {
  const calls: ShareData[] = [];
  const fakeFile = new File(['png'], 'glyphink-test.png', { type: 'image/png' });
  const result = await shareGlyphinkContent(
    { file: fakeFile, shareUrl: 'https://glyphink.app' },
    {
      canShare: () => false,
      share: async (data) => {
        calls.push(data);
      },
    }
  );
  assert.equal(result.method, 'text');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].files, undefined);
  assert.equal(
    calls[0].text,
    'check out this image (Made by Glyphink, try it https://glyphink.app)'
  );

  // Also test when file share rejects with a non-abort error
  const calls2: ShareData[] = [];
  const result2 = await shareGlyphinkContent(
    { file: fakeFile, shareUrl: 'https://glyphink.app' },
    {
      canShare: () => true,
      share: async (data) => {
        calls2.push(data);
        if (data.files) throw new TypeError('File sharing blocked');
      },
    }
  );
  assert.equal(result2.method, 'text');
  assert.equal(calls2.length, 2);
});

test('shareGlyphinkContent respects AbortError without falling back to clipboard', async () => {
  let clipboardCalled = false;
  const fakeFile = new File(['png'], 'glyphink-test.png', { type: 'image/png' });
  const result = await shareGlyphinkContent(
    { file: fakeFile },
    {
      canShare: () => true,
      share: async () => {
        const err = new Error('User cancelled');
        err.name = 'AbortError';
        throw err;
      },
      clipboard: {
        writeText: async () => {
          clipboardCalled = true;
        },
      },
    }
  );
  assert.equal(result.method, 'cancelled');
  assert.equal(clipboardCalled, false);
  assert.equal(getShareToastMessage(result), null);
});

test('shareGlyphinkContent falls back to clipboard copy then unavailable notice', async () => {
  let copied = '';
  const clipRes = await shareGlyphinkContent(
    { shareUrl: 'https://glyphink.app' },
    {
      clipboard: {
        writeText: async (text) => {
          copied = text;
        },
      },
    }
  );
  assert.equal(clipRes.method, 'clipboard');
  assert.equal(
    copied,
    'check out this image (Made by Glyphink, try it https://glyphink.app)'
  );
  assert.ok(getShareToastMessage(clipRes)?.message.includes('copied'));

  const unavailRes = await shareGlyphinkContent({}, {});
  assert.equal(unavailRes.method, 'unavailable');
  assert.ok(getShareToastMessage(unavailRes)?.message.includes('unavailable'));
});

test('makeSafeShareFilename sanitizes stems cleanly', () => {
  assert.equal(makeSafeShareFilename('Neon Pulse!', 'png'), 'neon-pulse.png');
  assert.equal(makeSafeShareFilename('   ', 'svg'), 'glyphink-image.svg');
});
