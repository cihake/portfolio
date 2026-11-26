/* Site header behavior (progressive enhancement; the nav works without it).
	- Phones (under 700px): the links collapse into a hamburger menu.
	- Wider screens: the sticky header shrinks while scrolling down and
	  grows again when scrolling up, hovering or focusing it, or sitting
	  at the top of the page. */
(function () {
	var header = document.querySelector('.site-header');
	var toggle = document.getElementById('nav-toggle');
	var nav = document.getElementById('site-nav');
	if (!header) return;

	var phone = window.matchMedia ? window.matchMedia('(max-width: 699px)') : null;

	/* ---------- Hamburger menu ---------- */
	function setMenu(open) {
		if (!toggle) return;
		header.classList.toggle('menu-open', open);
		toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
		toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
		toggle.setAttribute('title', open ? 'Close menu' : 'Menu');
		update();
	}

	function menuOpen() {
		return header.classList.contains('menu-open');
	}

	if (toggle && nav) {
		header.classList.add('js-nav');
		toggle.hidden = false;

		toggle.addEventListener('click', function () {
			setMenu(!menuOpen());
		});

		// Escape closes the menu and puts focus back on the button.
		document.addEventListener('keydown', function (event) {
			if (event.key !== 'Escape' || !menuOpen()) return;
			var inside = header.contains(document.activeElement);
			setMenu(false);
			if (inside) toggle.focus();
		});

		// Clicking outside the header, or choosing a link, closes it.
		document.addEventListener('click', function (event) {
			if (!menuOpen()) return;
			if (!header.contains(event.target) || event.target.closest('.site-nav a')) setMenu(false);
		});

		// Tabbing out of the header closes it.
		header.addEventListener('focusout', function (event) {
			if (menuOpen() && event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
		});

		// Rotating or resizing up to a wide screen resets the menu.
		var onBreakpoint = function () { if (menuOpen()) setMenu(false); };
		if (phone) {
			if (phone.addEventListener) phone.addEventListener('change', onBreakpoint);
			else if (phone.addListener) phone.addListener(onBreakpoint);
		}
	}

	/* ---------- Shrink on scroll (wide screens; CSS only applies it there) ---------- */
	var TOP_ZONE = 24;   // px from the top where the header is always full size
	var DELTA = 6;       // ignore tiny scroll jitters
	var lastY = window.pageYOffset || 0;
	var scrollingDown = false;
	var hovering = false;
	var ticking = false;

	function update() {
		var y = Math.max(0, window.pageYOffset || 0);
		var focused = header.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
		var compact = scrollingDown && y > TOP_ZONE && !hovering && !focused && !menuOpen();
		header.classList.toggle('is-compact', compact);
	}

	function onScroll() {
		if (ticking) return;
		ticking = true;
		window.requestAnimationFrame(function () {
			ticking = false;
			var y = Math.max(0, window.pageYOffset || 0);
			if (y <= TOP_ZONE) {
				scrollingDown = false;
				lastY = y;
			} else if (Math.abs(y - lastY) >= DELTA) {
				scrollingDown = y > lastY;
				lastY = y;
			}
			update();
		});
	}

	window.addEventListener('scroll', onScroll, { passive: true });
	header.addEventListener('mouseenter', function () { hovering = true; update(); });
	header.addEventListener('mouseleave', function () { hovering = false; update(); });
	header.addEventListener('focusin', update);
	header.addEventListener('focusout', function () { window.setTimeout(update, 0); });
	window.addEventListener('pageshow', function () { lastY = window.pageYOffset || 0; update(); });
})();
