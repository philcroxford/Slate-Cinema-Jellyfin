/* Slate Cinema Navigation v0.1.1 DEBUG (temporary diagnostic)
 * Companion to Slate Cinema CSS v0.1.8. TV album details only.
 * No network, storage, authentication, media calls, polling or dependencies.
 * Right at a control row's edge enters the visible album track list.
 * Left from a track returns to the previous control, or the nearest right-edge control.
 * Native focus, activation, playback, mouse and all other keys remain untouched.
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
        diagnostic.textContent = 'SLATE JS 0.1.1 LOADED | ' + (tv ? 'TV' : 'non-TV') + ' ' + window.innerWidth + 'x' + window.innerHeight + ' | pane: ' + (pane ? window.getComputedStyle(pane).overflowY : 'none') + ' | rows: ' + rows + '/' + allRows + ' | focus: ' + region + ' | ' + debugEvent + ' | ' + debugResult;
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

    function move(direction) {
        if (direction !== 'left' && direction !== 'right') return reject('not horizontal');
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
    document.addEventListener('focusin', showDiagnostic, true);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('command', onCommand, true);
    window.SlateCinemaNavigationV1 = {
        version: '0.1.1-debug',
        disable: function () {
            window.removeEventListener('keydown', onKey, true);
            document.removeEventListener('command', onCommand, true);
            document.removeEventListener('focusin', showDiagnostic, true);
            if (diagnostic && diagnostic.parentNode) diagnostic.parentNode.removeChild(diagnostic);
            delete window.SlateCinemaNavigationV1;
        }
    };
}());
