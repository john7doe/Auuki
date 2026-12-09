import { xf, clamp } from '../functions.js';

class MoxyGraph extends HTMLElement {
    constructor() {
        super();
        const self = this;

        this.Key = {
            smo2: 'smo2',
            thb: 'thb',
            heartRate: 'heartRate',
            power: 'power',
        };

        // Moxy defined ranges and color codes:
        //
        // SmO2 range: 0 - 100,   step: 0.1, <30% - blue, 30%-70% - green, >70% red
        // THb  range: 0 - 40.00, step: 0.01, 8.0 - 15.0, orange
        //
        // We are going to use just green for SmO2, because we are going to add
        // HeartRate layer and it is going to be red and we don't want those to clash

        // initial state
        this.smo2 = {value: 0, x: 0, min: 0, max: 100};
        this.thb = {value: 0, x: 0, min: 8, max: 15};
        this.heartRate = {value: 0, x: 0, min: 30, max: 200};
        this.power = {value: 0, x: 0, min: 0, max: 600};

        this.path = {smo2: [], thb: [], heartRate: [], power: []};
        this.$path = {};
        this.xAxis = {min: 0, max: 100};
        this.yAxis = {min: 0, max: 100};
        this.step = 1;
        this.width = 0;
        this.x = 0;

        // configurations
        this.prop = {
            elapsed: 'watch:elapsed',
            smo2: 'db:smo2',
            thb: 'db:thb',
            heartRate: 'db:heartRate',
            power: 'db:power1s',
        };
        this.selectors = {
            svg: '#moxy-svg',
            path: {
                smo2: '#moxy-path-smo2',
                thb: '#moxy-path-thb',
                heartRate: '#moxy-path-hr',
                power: '#moxy-path-power',
            },
        };
        this.color = {
            smo2: '#57C057',
            thb: '#FF663A',
            heartRate: '#FE340B',
            power: '#F8C73A',
        };
        this.stroke = {
            all: 1,
        };
        this.handlers = {
            smo2:      (value) => self.smo2.value = value,
            heartRate: (value) => self.heartRate.value = value,
            power:     (value) => self.power.value = value,
            thb:       (value) => {
                self.adjustYMinMaxFor('thb', value);
                self.thb.value = value;
            }
        };

        this.postInit();
    }
    postInit() {
        // overwrite in child classes
    }
    connectedCallback() {
        const self = this;
        this.abortController = new AbortController();
        this.signal = { signal: self.abortController.signal };

        this.$svg  = this.querySelector(this.selectors.svg);
        this.onResize();
        this.resizeObserver = new ResizeObserver(() => this.onResize());
        this.resizeObserver.observe(this);

        for(let key in this.Key) {
            // this.path[key] = [];
            this.$path[key] = this.querySelector(this.selectors.path[key]);
            this.$path[key].setAttribute('stroke', this.color[key]);
            xf.sub(`${this.prop[key]}`, this.handlers[key].bind(this), this.signal);
        }

        xf.sub(`${this.prop.elapsed}`, this.onElapsed.bind(this), this.signal);
    }
    disconnectedCallback() {
        this.abortController.abort();
        this.resizeObserver.disconnect();
    }
    onResize() {
        // Keep collecting samples even if the dashboard is initially hidden.
        const width = Math.floor(this.getBoundingClientRect().width);
        this.width = width || this.width || Math.max(1, window.innerWidth);
        this.$svg.setAttribute('viewBox', `0 0 ${this.width} ${this.yAxis.max}`);
    }
    adjustYMinMaxFor(key, value) {
        if(this[key].value === 0) {
            this[key].min = value - 1;
            this[key].max = value + 1;
        }
        // this[key].value = value;
        if(value < this[key].min) {
            this[key].min = value;
        }
        if(value > this[key].max) {
            this[key].max = value;
        }
    }
    onElapsed() {
        this.x = Math.min(this.x, this.width - 1);
        for(let key in this.path) {
            this.calcStep(key);
            this.renderStep(key);
        }

        // move x to the right for the next elapsed interval
        this.x += this.step;
    }
    // this.smo2 =      {value: 0, x: 0, min:  0, max: 100};
    // this.thb =       {value: 0, x: 0, min:  8, max:  15};
    // this.heartRate = {value: 0, x: 0, min: 30, max: 200};
    // this.power =     {value: 0, x: 0, min:  0, max: 600};
    // this.xAxis =     {min: 0, max: 100};
    // this.yAxis =     {min: 0, max: 100};
    translate(value, inMin, inMax, outMin, outMax) {
        return (value - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
    }
    translateY(key, value) {
        return this.yAxis.max - this.translate(
            clamp(this[key].min, this[key].max, value),
            this[key].min,
            this[key].max,
            this.yAxis.min,
            this.yAxis.max
        );
    }
    calcStep(key) {
        const path = this.path[key];
        const y = this.translateY(key, this[key].value);
        // Keep the newest samples at x = 0..width-1, including after a shrink.
        const overflow = path.length - this.x * 2;
        if(overflow > 0) {
            path.splice(0, overflow);
            for(let i = 0; i < path.length; i += 2) {
                path[i] = i / 2;
            }
        }
        path.push(this.x, y);
    }
    renderStep(key) {
        const points = this.path[key].join(',');
        this.$path[key].setAttribute('points', points);
    }
}

customElements.define('moxy-graph', MoxyGraph);

export {
    MoxyGraph,
}
