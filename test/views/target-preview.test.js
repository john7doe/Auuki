/**
 * @jest-environment jsdom
 */

import { xf } from '../../src/functions.js';
import { models } from '../../src/models/models.js';
import '../../src/views/data-views.js';

describe('Workout target previews', () => {
    let onResize;
    beforeAll(() => {
        global.ResizeObserver = jest.fn(callback => {
            onResize = callback;
            return {observe: jest.fn(), disconnect: jest.fn()};
        });
    });
    afterAll(() => { delete global.ResizeObserver; });

    test('target previews render updates and clear when the workout ends', () => {
        const cases = [
            ['power-target-preview', 'powerTargetPreview', 240, '→ 240'],
            ['cadence-target-preview', 'cadenceTargetPreview', 90, '→ 90'],
            ['slope-target-preview', 'slopeTargetPreview', 4.8, '→ 4.8'],
        ];

        for(const [tag, prop, value, text] of cases) {
            const element = document.createElement(tag);
            document.body.append(element);

            xf.dispatch(`db:${prop}`, {[prop]: {value, secondsUntil: 15}});
            expect(element.textContent).toBe(text);

            xf.dispatch(`db:${prop}`, {[prop]: null});
            expect(element.textContent).toBe('');
            element.remove();
        }
    });

    test('power handoff follows the workout countdown and clears at the boundary', () => {
        const row = document.createElement('div');
        row.className = 'power-target-row';
        row.innerHTML = '<power-target></power-target><power-target-preview></power-target-preview>';
        const entrance = {effect: {target: row.querySelector('power-target-preview')}, currentTime: 0};
        const handoff = {effect: {target: row.querySelector('power-target')}, currentTime: 0};
        row.getAnimations = () => [entrance, handoff];
        document.body.append(row);

        xf.dispatch('db:powerTarget', {powerTarget: 77});
        const preview = (secondsUntil, value = 158) => xf.dispatch('db:powerTargetPreview', {
            powerTargetPreview: {value, secondsUntil},
        });
        preview(15);
        const upcoming = row.querySelector('.target-upcoming');
        expect(row.style.getPropertyValue('--time-to-target')).toBe('15s');
        entrance.currentTime = 1000;
        handoff.currentTime = 1000;
        preview(2);
        expect(row.style.getPropertyValue('--time-to-target')).toBe('2s');
        expect(entrance.currentTime).toBe(1000);
        expect(handoff.currentTime).toBe(0);
        expect(row.querySelector('.target-upcoming')).toBe(upcoming);
        expect(row.textContent).toBe('77→ 158');

        xf.dispatch('db:watchStatus', {watchStatus: 'paused'});
        expect(row.classList.contains('target-paused')).toBe(true);
        xf.dispatch('db:watchStatus', {watchStatus: 'started'});
        expect(row.classList.contains('target-paused')).toBe(false);
        xf.dispatch('db:powerTarget', {powerTarget: 158});
        preview(10, 180);
        expect(entrance.currentTime).toBe(0);
        expect(row.textContent).toBe('158→ 180');
        xf.dispatch('db:powerTargetPreview', {powerTargetPreview: null});
        expect(row.textContent).toBe('158');
        row.remove();
    });

    describe('Intervals.icu API-key controls', () => {
        test('connect uses the supplied key and disconnect clears it', async () => {
            await models.api.intervals.disconnect();
            const controls = document.createElement('o-auth');
            controls.innerHTML = `
                <button id="intervals--connect--button"></button>
                <input id="intervals--api-key--input">
            `;
            document.body.append(controls);
            const input = controls.querySelector('input');
            input.value = 'test-api-key';

            controls.onAction(':intervals');
            expect(models.api.intervals.getKey()).toBe('test-api-key');

            controls.onAction(':intervals');
            expect(models.api.intervals.hasKey()).toBe(false);
            expect(input.value).toBe('');
            controls.remove();
        });
    });

    test('upstream text-event overlay and target preview update independently', () => {
        const cue = document.createElement('workout-text-event');
        const preview = document.createElement('cadence-target-preview');
        document.body.append(cue, preview);

        xf.dispatch('db:workoutTextEvent', {workoutTextEvent: 'Spin faster'});
        xf.dispatch('db:cadenceTargetPreview', {
            cadenceTargetPreview: {value: 0, secondsUntil: 10},
        });

        expect(cue.textContent).toBe('Spin faster');
        expect(cue.classList.contains('active')).toBe(true);
        expect(preview.textContent).toBe('→ –');

        xf.dispatch('db:workoutTextEvent', {workoutTextEvent: ''});
        expect(cue.classList.contains('active')).toBe(false);
        expect(preview.textContent).toBe('→ –');

        cue.remove();
        preview.remove();
    });

    test('fits a cue after showing a hidden graph and grows it again for a shorter cue', () => {
        const cue = document.createElement('workout-text-event');
        document.body.append(cue);
        const box = cue.firstElementChild;
        let height = 0;
        Object.defineProperties(box, {
            clientWidth: {get: () => 200},
            clientHeight: {get: () => height},
            scrollWidth: {get: () => 200},
            scrollHeight: {get() {
                const lines = box.textContent.split('\n').length;
                return Math.max(height, lines * parseFloat(box.style.fontSize) * 1.25);
            }},
        });
        xf.dispatch('db:workoutTextEvent', {workoutTextEvent: 'Sit tall\nBreathe'});
        expect(box.style.fontSize).toBe('');
        height = 100;
        onResize();
        expect(parseFloat(box.style.fontSize)).toBeCloseTo(40, 0);
        xf.dispatch('db:workoutTextEvent', {workoutTextEvent: 'Go!'});
        expect(parseFloat(box.style.fontSize)).toBeCloseTo(80, 0);
        cue.remove();
    });
});
