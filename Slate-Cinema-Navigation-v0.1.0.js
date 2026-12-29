/* Slate Cinema Navigation v0.1.0 (experimental)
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
        if (direction !== 'left' && direction !== 'right') return false;
        if (!document.documentElement.classList.contains('layout-tv') &&
            !document.body.classList.contains('layout-tv')) return false;
        if (window.innerWidth < 900 || window.innerHeight < 500) return false;
        if (document.querySelector('.dialogContainer .dialog.opened')) return false;

        var active = document.activeElement;
        if (!active || !active.closest || active.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return false;
        var page = active.closest('#itemDetailPage');
        if (!page) return false;
        var ribbon = page.querySelector('.detailPagePrimaryContainer > .detailRibbon');
        var pane = page.querySelector('.detailPagePrimaryContainer > .detailPagePrimaryContent');
        var group = ribbon && ribbon.querySelector('.mainDetailButtons');
        // Require the independently scrollable v0.1.8 layout, not a stock page.
        if (!group || !pane || window.getComputedStyle(pane).overflowY !== 'scroll') return false;

        var control = active.closest('button');
        var source = active.closest(albumTrack);
        var withinControls = control && group.contains(control);
        if ((direction === 'right' && !withinControls) ||
            (direction === 'left' && !source)) return false;

        var buttons = Array.prototype.filter.call(group.querySelectorAll('button'), visible);
        if (!buttons.length) return false;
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
            })) return false;

            var tracks = visibleTracks(page, pane);
            if (!tracks.length) return false;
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

        if (!target || !visible(target)) return false;
        try { target.focus({ preventScroll: true }); }
        catch (error) { target.focus(); }
        if (document.activeElement !== target) return false;
        previous.set(page, state);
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
        if (move(keyDirection(event))) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }

    function onCommand(event) {
        if (event.defaultPrevented || !event.cancelable || !event.detail) return;
        if (move(event.detail.command)) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }

    window.addEventListener('keydown', onKey, true);
    document.addEventListener('command', onCommand, true);
    window.SlateCinemaNavigationV1 = {
        version: '0.1.0',
        disable: function () {
            window.removeEventListener('keydown', onKey, true);
            document.removeEventListener('command', onCommand, true);
            delete window.SlateCinemaNavigationV1;
        }
    };
}());
