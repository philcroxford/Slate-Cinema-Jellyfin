/* Slate Cinema Navigation v0.1.2 DEBUG (temporary diagnostic)
 * Companion to Slate Cinema CSS v0.1.8. TV album details only.
 * No network, storage, authentication, media calls, polling or dependencies.
 * Right at a control row's edge enters the visible album track list.
 * Left from a track returns to the previous control, or the nearest right-edge control.
 * Right from track stays in the list; Up/Down follows the actual track order.
 * Native activation, playback, mouse and other keys remain untouched.
 */
(function () {
    'use strict';
    if (window.SlateCinemaNavigationV1) return;

    var albumTrack = '#listChildrenCollapsible:not(.hide) button.listItem[data-type="Audio"][data-action="playallfromhere"]';
    var previous = new WeakMap();
    var debugEvent = 'waiting for input';
    var debugResult = 'ready';
    var diagnostic = null;

    function showDiagnostic() {
        if (!document.body) return;
        if (!diagnostic) {
            diagnostic = document.createElement('div');
            diagnostic.id = 'slate-navigation-debug';
            diagnostic.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;background:#10171e;color:#72d8cb;border:1px solid #72d8cb;border-radius:5px;padding:7px 11px;font:14px/1.35 Arial,sans-serif;max-width:96vw;pointer-events:none;white-space:normal;';
            diagnostic.setAttribute('aria-hidden', 'true');
            document.body.appendChild(diagnostic);
        }
        var active = document.activeElement;
        var page = active && active.closest ? active.closest('#itemDetailPage') : null;
        if (!page) {
            var pages = document.querySelectorAll('#itemDetailPage');
            for (var i = 0; i < pages.length; i++) {
                if (pages[i].getClientRects().length) { page = pages[i]; break; }
            }
        }
        var pane = page && page.querySelector('.detailPagePrimaryContainer > .detailPagePrimaryContent');
        var group = page && page.querySelector('.mainDetailButtons');
        var rows = page ? page.querySelectorAll(albumTrack).length : 0;
        var allRows = page ? page.querySelectorAll('#listChildrenCollapsible .listItem[data-type="Audio"]').length : 0;
        var region = active && group && group.contains(active) ? 'controls' : active && active.closest && active.closest('.listItem[data-type="Audio"]') ? 'track' : 'other';
        var tv = document.documentElement.classList.contains('layout-tv') || document.body.classList.contains('layout-tv');
        diagnostic.textContent = 'SLATE JS 0.1.2 LOADED | ' + (tv ? 'TV' : 'non-TV') + ' ' + window.innerWidth + 'x' + window.innerHeight + ' | pane: ' + (pane ? window.getComputedStyle(pane).overflowY : 'none') + ' | rows: ' + rows + '/' + allRows + ' | focus: ' + region + ' | ' + debugEvent + ' | ' + debugResult;
    }
    function reject(reason) { debugResult = reason; return false; }


    function visible(element) {
        if (!element || element.disabled || element.getAttribute('tabindex') === '-1') return false;
        var rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 &&
            window.getComputedStyle(element).visibility !== 'hidden';
    }

    function midY(rect) { return (rect.top + rect.bottom) / 2; }

    function visibleTracks(page, pane) {
        var clip = pane.getBoundingClientRect();
        return Array.prototype.filter.call(page.querySelectorAll(albumTrack), function (element) {
            if (!visible(element)) return false;
            var rect = element.getBoundingClientRect();
            return midY(rect) >= Math.max(clip.top, 0) &&
                midY(rect) <= Math.min(clip.bottom, window.innerHeight);
        });
    }

    function nearestY(elements, sourceRect) {
        var best = null;
        var distance = Infinity;
        elements.forEach(function (element) {
            var d = Math.abs(midY(element.getBoundingClientRect()) - midY(sourceRect));
            if (d < distance) { distance = d; best = element; }
        });
        return best;
    }

    // Bring the album back into view when Jellyfin returns focus from a
    // recommendation, then reveal the row within its own scroll pane.
    function restoreAlbumView(page, pane, track) {
        var bounds = pane.getBoundingClientRect();
        if (bounds.top < -8 || bounds.bottom < 60 || bounds.top > window.innerHeight - 60) {
            var outer = pane.parentElement;
            while (outer && outer !== document.body) {
                if (outer.scrollTop > 0) outer.scrollTop = 0;
                outer = outer.parentElement;
            }
            var root = document.scrollingElement || document.documentElement;
            if (root && root.scrollTop > 0) root.scrollTop = 0;
            bounds = pane.getBoundingClientRect();
        }
        if (!track) return;
        var rect = track.getBoundingClientRect();
        var top = Math.max(bounds.top + 4, 0);
        var bottom = Math.min(bounds.bottom - 4, window.innerHeight);
        if (bottom <= top) return;
        // Leave room for up to two following tracks whenever the pane permits it.
        var lookAhead = Math.min(rect.height * 2, Math.max(0, (bottom - top - rect.height) / 2));
        if (rect.top < top) pane.scrollTop += rect.top - top;
        else if (rect.bottom > bottom - lookAhead) pane.scrollTop += rect.bottom - (bottom - lookAhead);
    }

    function onFocus(event) {
        var active = event.target;
        if (active && active.closest && document.documentElement.classList.contains('layout-tv')) {
            var page = active.closest('#itemDetailPage');
            var track = active.closest(albumTrack);
            var controls = active.closest('.detailRibbon .mainDetailButtons');
            if (page && (track || controls)) {
                var pane = page.querySelector('.detailPagePrimaryContainer > .detailPagePrimaryContent');
                if (pane && window.getComputedStyle(pane).overflowY === 'scroll') {
                    restoreAlbumView(page, pane, track);
                }
            }
        }
        showDiagnostic();
    }

    function move(direction) {
        if (['left','right','up','down'].indexOf(direction) === -1) return reject('not directional');
        if (!document.documentElement.classList.contains('layout-tv') &&
            !document.body.classList.contains('layout-tv')) return reject('not TV layout');
        if (window.innerWidth < 900 || window.innerHeight < 500) return reject('viewport below threshold');
        if (document.querySelector('.dialogContainer .dialog.opened')) return reject('dialog open');

        var active = document.activeElement;
        if (!active || !active.closest || active.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return reject('no eligible focused element');
        var page = active.closest('#itemDetailPage');
        if (!page) return reject('not album page');
        var ribbon = page.querySelector('.detailPagePrimaryContainer > .detailRibbon');
        var pane = page.querySelector('.detailPagePrimaryContainer > .detailPagePrimaryContent');
        var group = ribbon && ribbon.querySelector('.mainDetailButtons');
        // Require the independently scrollable v0.1.8 layout, not a stock page.
        if (!group || !pane || window.getComputedStyle(pane).overflowY !== 'scroll') return reject('album pane or CSS mismatch');

        var control = active.closest('button');
        var source = active.closest(albumTrack);
        var withinControls = control && group.contains(control);

        // Nothing actionable lies to the right of a track in this layout.
        // Consume the key so native spatial navigation cannot choose a card below.
        if (source && direction === 'right') {
            restoreAlbumView(page, pane, source);
            debugResult = 'right edge held';
            return true;
        }

        // Traverse the real track rows in disc/track order; preserve native
        // behaviour at the first/last track so Home and recommendations are reachable.
        if (direction === 'up' || direction === 'down') {
            if (!source) return reject('native vertical outside tracks');
            var rows = page.querySelectorAll(albumTrack);
            var index = Array.prototype.indexOf.call(rows, source);
            var step = direction === 'up' ? -1 : 1;
            var next = index + step;
            if (index < 0) return reject('track not found');
            while (next >= 0 && next < rows.length && !visible(rows[next])) next += step;
            if (next < 0 || next >= rows.length) return reject('native list boundary');
            try { rows[next].focus({preventScroll:true}); }
            catch (error) { rows[next].focus(); }
            if (document.activeElement !== rows[next]) return reject('focus call failed');
            var trackState = previous.get(page) || {};
            trackState.track = rows[next];
            previous.set(page, trackState);
            restoreAlbumView(page, pane, rows[next]);
            debugResult = 'track ' + (next + 1) + '/' + rows.length;
            return true;
        }

        if ((direction === 'right' && !withinControls) ||
            (direction === 'left' && !source)) return reject('focus outside crossing');

        var buttons = Array.prototype.filter.call(group.querySelectorAll('button'), visible);
        if (!buttons.length) return reject('no visible buttons');
        var state = previous.get(page) || {};
        var target;

        if (direction === 'right') {
            var currentRect = control.getBoundingClientRect();
            // Let Jellyfin navigate between controls on the same visual row.
            if (buttons.some(function (button) {
                if (button === control) return false;
                var rect = button.getBoundingClientRect();
                return rect.left > currentRect.left + 1 &&
                    rect.top < currentRect.bottom && rect.bottom > currentRect.top;
            })) return reject('native next control');

            var tracks = visibleTracks(page, pane);
            if (!tracks.length) return reject('no visible matching tracks');
            target = tracks.indexOf(state.track) !== -1 ?
                state.track : nearestY(tracks, currentRect);
            state.control = control;
        } else {
            var trackRect = source.getBoundingClientRect();
            // Prefer the control used to enter the list, if it still exists.
            target = buttons.indexOf(state.control) !== -1 ? state.control :
                nearestY(buttons.filter(function (button) {
                    var rect = button.getBoundingClientRect();
                    return !buttons.some(function (other) {
                        if (other === button) return false;
                        var otherRect = other.getBoundingClientRect();
                        return otherRect.left > rect.left + 1 &&
                            otherRect.top < rect.bottom && otherRect.bottom > rect.top;
                    });
                }), trackRect);
            state.track = source;
        }

        if (!target || !visible(target)) return reject('no valid target');
        try { target.focus({ preventScroll: true }); }
        catch (error) { target.focus(); }
        if (document.activeElement !== target) return reject('focus call failed');
        previous.set(page, state);
        restoreAlbumView(page, pane, target.closest(albumTrack));
        debugResult = 'crossing OK';
        return true;
    }

    function keyDirection(event) {
        var key = event.key || event.code;
        var code = event.keyCode;
        if (/^(ArrowRight|NavigationRight|GamepadDPadRight|GamepadLeftThumbRight)$/.test(key) ||
            code === 39 || code === 141 || code === 206 || code === 213) return 'right';
        if (/^(ArrowLeft|NavigationLeft|GamepadDPadLeft|GamepadLeftThumbLeft)$/.test(key) ||
            code === 37 || code === 140 || code === 205 || code === 214) return 'left';
        if (/^(ArrowUp|NavigationUp|GamepadDPadUp|GamepadLeftThumbUp)$/.test(key) ||
            code === 38 || code === 138 || code === 203 || code === 211) return 'up';
        if (/^(ArrowDown|NavigationDown|GamepadDPadDown|GamepadLeftThumbDown)$/.test(key) ||
            code === 40 || code === 139 || code === 204 || code === 212) return 'down';
        return '';
    }

    function onKey(event) {
        if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey ||
            event.shiftKey || event.isComposing || !event.cancelable) return;
        debugEvent = 'key: ' + (event.key || event.code || '?') + '/' + event.keyCode;
        if (move(keyDirection(event))) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
        showDiagnostic();
    }

    function onCommand(event) {
        if (event.defaultPrevented || !event.cancelable || !event.detail) return;
        debugEvent = 'command: ' + event.detail.command;
        if (move(event.detail.command)) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
        showDiagnostic();
    }

    if (document.body) showDiagnostic();
    else document.addEventListener('DOMContentLoaded', showDiagnostic, { once: true });
    document.addEventListener('focusin', onFocus, true);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('command', onCommand, true);
    window.SlateCinemaNavigationV1 = {
        version: '0.1.2-debug',
        disable: function () {
            window.removeEventListener('keydown', onKey, true);
            document.removeEventListener('command', onCommand, true);
            document.removeEventListener('focusin', onFocus, true);
            if (diagnostic && diagnostic.parentNode) diagnostic.parentNode.removeChild(diagnostic);
            delete window.SlateCinemaNavigationV1;
        }
    };
}());
