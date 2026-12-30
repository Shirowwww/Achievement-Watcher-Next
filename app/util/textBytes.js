'use strict';

// Notepad's "Unicode" and PowerShell's Out-File write UTF-16, which read as UTF-8 is one unreadable line.
const UTF16_ENCODINGS = { fffe: 'utf-16le', feff: 'utf-16be' };

const utf16Encoding = (buffer) => UTF16_ENCODINGS[buffer.toString('hex', 0, 2)] || '';

// The text of a file in UTF-8 or UTF-16, without its byte order mark.
const decodeText = (buffer) => new TextDecoder(utf16Encoding(buffer) || 'utf-8').decode(buffer);

module.exports = { decodeText, utf16Encoding };
