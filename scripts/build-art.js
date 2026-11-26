/* Builds the gallery on art.html from assets/art/gallery.json.

   To add a piece:
     1. Put the image in assets/art/ (PNG, JPG, WebP or GIF; web-sized, ideally
        under about 1.5 MB and no wider than about 2000 px).
     2. Add an entry to assets/art/gallery.json:

          { "file": "my-doodle.jpg",
            "title": "My doodle",
            "alt": "What the picture shows, for people who can't see it.",
            "year": 2026 }

        "file", "title" and "alt" are required. "year" is optional.
        The gallery shows the pieces in the same order as the file, so put the
        piece you want first at the top.
     3. Run:  node scripts/build-art.js

   The script checks every entry, reads each image's size (so the page doesn't
   jump around while images load), and rewrites the gallery between the two
   "art:" comments in art.html. If anything is wrong it stops and leaves the
   page alone. Vercel runs it on every deploy (see vercel.json). No packages
   needed. */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ART_DIR = path.join(ROOT, 'assets', 'art');
const MANIFEST = path.join(ART_DIR, 'gallery.json');
const PAGE = path.join(ROOT, 'art.html');
const START_MARK = '<!-- art:start';
const END_MARK = '<!-- art:end -->';
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
const BIG_FILE = 1.5 * 1024 * 1024;
const FIELDS = ['file', 'title', 'alt', 'year'];

// ---------- image size, read straight from the file header ----------

function imageSize(buf, name) {
	var ext = path.extname(name).toLowerCase();
	if (ext === '.png') {
		if (buf.length > 24 && buf.toString('latin1', 1, 4) === 'PNG') {
			return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
		}
	} else if (ext === '.gif') {
		if (buf.length > 10 && buf.toString('latin1', 0, 3) === 'GIF') {
			return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
		}
	} else if (ext === '.jpg' || ext === '.jpeg') {
		if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
			var i = 2;
			while (i + 9 < buf.length) {
				if (buf[i] !== 0xff) { i += 1; continue; }
				var marker = buf[i + 1];
				if (marker === 0xff) { i += 1; continue; }
				if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
					return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
				}
				i += 2 + buf.readUInt16BE(i + 2);
			}
		}
	} else if (ext === '.webp') {
		if (buf.length > 30 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
			var kind = buf.toString('latin1', 12, 16);
			if (kind === 'VP8 ') {
				return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
			}
			if (kind === 'VP8L') {
				var bits = buf.readUInt32LE(21);
				return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
			}
			if (kind === 'VP8X') {
				return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
			}
		}
	}
	return null;
}

// ---------- helpers ----------

function escapeHtml(text) {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function readPieces() {
	var errors = [];
	var warnings = [];
	var pieces = [];

	if (!fs.existsSync(MANIFEST)) {
		return { errors: ['assets/art/gallery.json not found. Create it with [] for an empty gallery.'], warnings: warnings, pieces: pieces };
	}

	var list;
	try {
		list = JSON.parse(fs.readFileSync(MANIFEST, 'utf8').replace(/^﻿/, ''));
	} catch (e) {
		return { errors: ['assets/art/gallery.json is not valid JSON (' + e.message + ')'], warnings: warnings, pieces: pieces };
	}
	if (!Array.isArray(list)) {
		return { errors: ['assets/art/gallery.json must be a list: [ { ... }, { ... } ]'], warnings: warnings, pieces: pieces };
	}

	var seen = {};
	list.forEach(function (entry, index) {
		var label = 'entry ' + (index + 1) + (entry && typeof entry.file === 'string' ? ' (' + entry.file + ')' : '');
		var problems = [];
		if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
			errors.push('entry ' + (index + 1) + ': must be an object like { "file": ..., "title": ..., "alt": ... }');
			return;
		}
		Object.keys(entry).forEach(function (key) {
			if (FIELDS.indexOf(key) === -1) problems.push('unknown field "' + key + '" (allowed: ' + FIELDS.join(', ') + ')');
		});

		var file = typeof entry.file === 'string' ? entry.file.trim() : '';
		var title = typeof entry.title === 'string' ? entry.title.replace(/\s+/g, ' ').trim() : '';
		var alt = typeof entry.alt === 'string' ? entry.alt.replace(/\s+/g, ' ').trim() : '';
		var year = entry.year;

		if (!file) problems.push('"file" is missing');
		if (!title) problems.push('"title" is missing');
		if (!alt) problems.push('"alt" is missing. Describe what the picture shows, for people who can\'t see it.');
		if (year !== undefined && !(Number.isInteger(year) && year >= 1900 && year <= 2100)) {
			problems.push('"year" must be a four-digit number like 2026 (or leave it out)');
		}

		var size = null;
		if (file) {
			if (/[\\/]/.test(file)) {
				problems.push('"file" should be just the file name, with no folders');
			} else if (!IMAGE_EXT.test(file)) {
				problems.push('"' + file + '" is not a PNG, JPG, WebP or GIF');
			} else if (seen[file.toLowerCase()]) {
				problems.push('"' + file + '" is listed twice');
			} else {
				seen[file.toLowerCase()] = true;
				var full = path.join(ART_DIR, file);
				if (!fs.existsSync(full)) {
					problems.push('image not found: assets/art/' + file);
				} else {
					var bytes = fs.readFileSync(full);
					size = imageSize(bytes, file);
					if (!size || !size.width || !size.height) problems.push('could not read the size of assets/art/' + file + ' (is the file damaged?)');
					if (bytes.length > BIG_FILE) {
						warnings.push(file + ' is ' + (bytes.length / 1048576).toFixed(1) + ' MB. Smaller files load faster; try exporting it at about 2000 px wide.');
					}
				}
			}
		}

		if (problems.length) {
			problems.forEach(function (p) { errors.push(label + ': ' + p); });
		} else {
			pieces.push({ file: file, title: title, alt: alt, year: year, width: size.width, height: size.height });
		}
	});

	// Images sitting in the folder that no entry uses
	if (fs.existsSync(ART_DIR)) {
		fs.readdirSync(ART_DIR).forEach(function (f) {
			if (IMAGE_EXT.test(f) && !seen[f.toLowerCase()] && f.charAt(0) !== '_') {
				warnings.push(f + ' is in assets/art/ but not listed in gallery.json, so it is not on the page.');
			}
		});
	}

	return { errors: errors, warnings: warnings, pieces: pieces };
}

function galleryHtml(pieces, eol, indent) {
	var T = '\t';
	if (!pieces.length) {
		return indent + '<p class="gallery-empty">New art is on its way. Check back soon.</p>';
	}
	var lines = [indent + '<ul class="gallery-grid">'];
	pieces.forEach(function (p, i) {
		var caption = p.title + (p.year ? ' (' + p.year + ')' : '');
		// The first few images load right away; the rest wait until they are near the screen.
		var loading = i < 4 ? '' : ' loading="lazy"';
		lines.push(
			indent + T + '<li class="gallery-item">',
			indent + T + T + '<figure>',
			indent + T + T + T + '<img src="assets/art/' + escapeHtml(encodeURI(p.file)) + '" alt="' + escapeHtml(p.alt) + '" width="' + p.width + '" height="' + p.height + '"' + loading + ' decoding="async">',
			indent + T + T + T + '<figcaption class="visually-hidden">' + escapeHtml(caption) + '</figcaption>',
			indent + T + T + '</figure>',
			indent + T + '</li>'
		);
	});
	lines.push(indent + '</ul>');
	return lines.join(eol);
}

function main() {
	var result = readPieces();
	result.warnings.forEach(function (w) { console.warn('warning: ' + w); });
	if (result.errors.length) {
		console.error('assets/art/gallery.json:');
		result.errors.forEach(function (e) { console.error('  - ' + e); });
		console.error('\nNo changes made. Fix the problems above and run the script again.');
		process.exit(1);
	}

	var page = fs.readFileSync(PAGE, 'utf8');
	var eol = page.indexOf('\r\n') !== -1 ? '\r\n' : '\n';
	var startAt = page.indexOf(START_MARK);
	var endAt = page.indexOf(END_MARK);
	if (startAt === -1 || endAt === -1 || endAt < startAt) {
		console.error('art.html needs both comments around the gallery:\n  ' + START_MARK + ' ... -->\n  ' + END_MARK);
		process.exit(1);
	}
	var startEnd = page.indexOf('-->', startAt) + 3;
	var lineStart = page.lastIndexOf('\n', endAt) + 1;
	var indent = page.slice(lineStart, endAt); // whitespace before the end comment

	var body = galleryHtml(result.pieces, eol, indent);
	var updated = page.slice(0, startEnd) + eol + body + eol + indent + page.slice(endAt);

	if (updated !== page) fs.writeFileSync(PAGE, updated, 'utf8');
	var n = result.pieces.length;
	console.log('art: ' + n + ' piece' + (n === 1 ? '' : 's') + ' in art.html' + (updated === page ? ' (already up to date)' : ''));
	if (!n) console.log('  (no pieces listed in assets/art/gallery.json yet)');
}

main();
