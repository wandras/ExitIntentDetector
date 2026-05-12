window.wa = window.wa || {};

wa.ExitIntentDetector = class ExitIntentDetector {
	/**
	 * ExitIntentDetector detects possible user abandonment intentions on both desktop and mobile devices.
	 *
	 * On desktop environments, the detector monitors the mouse position and triggers the exit intent
	 * event when the pointer moves upward inside a configurable top viewport area and immediately exits
	 * the document boundary.
	 *
	 * On mobile environments, where no mouse pointer exists, the detector approximates exit intent by
	 * tracking multiple fast upward swipe gestures occurring within a limited time window, simulating
	 * the user's attempt to rapidly dismiss or abandon the current browsing context.
	 *
	 * The component exposes a configurable callback invoked when the exit intent condition is satisfied
	 * and internally manages a cooldown timespan to prevent repeated triggers in rapid succession.
	 */
    #config;
    #lastTriggerTime;
	
    #isMouseInTopZone;
    #hasMouseMovedInside;
    #lastMouseY;
    #isMovingUp;
	
    #touchStartY;
    #touchStartTime;
    #mobileSwipeHits;
	
    #handleMouseMove;
    #handleMouseOut;
    #handleTouchStart;
    #handleTouchEnd;
	
    constructor(config = {}) {
		this.#config = {
			onExitIntent: function(eventData) {}, // callback invoked when the exit intent event occurs
			topZone: 80, // upper beam of the browser to record the mouse hovering towards the upper border while exiting from the document
			mobileSwipeThreshold: 60, // minimum upward swipe distance in pixels required to consider the gesture as a possible exit intent signal
			mobileSwipeMaxDurationMs: 500, // maximum duration in milliseconds allowed for a swipe gesture to be considered fast enough
			mobileHitsRequired: 3, // number of valid upward swipe gestures required to trigger the mobile exit intent detection
			mobileWindowMs: 2000, // maximum timespan in milliseconds within which the required swipe gestures must occur
			cooldownMs: 10000 // timespan after the exit intent event which disables the monitoring
		};
		
        this.setConfig(config);
		
		this.#lastTriggerTime = 0; // timestamp of the last detected exit intent event, used to enforce the cooldown period
		
		this.#isMouseInTopZone = false; // true when the mouse pointer is inside the configured upper viewport area
		this.#hasMouseMovedInside = false; // true after at least one mousemove event occurred inside the document
		this.#lastMouseY = null; // last recorded vertical mouse coordinate used to detect upward movement direction
		this.#isMovingUp = false; // true when the latest mouse movement direction is upward
		
		this.#touchStartY = null; // vertical coordinate of the initial touch point used to calculate swipe direction and distance
		this.#touchStartTime = null; // timestamp of the touchstart event used to calculate swipe duration
		this.#mobileSwipeHits = []; // queue of valid upward swipe timestamps used to detect repeated mobile exit intent gestures
		
        this.#handleMouseMove = this.#onMouseMove.bind(this);
        this.#handleMouseOut = this.#onMouseOut.bind(this);
        this.#handleTouchStart = this.#onTouchStart.bind(this);
        this.#handleTouchEnd = this.#onTouchEnd.bind(this);
    }
    setConfig(config = {}) {
		// Applies user-defined configuration overrides to the internal detector settings
        Object.keys(this.#config).forEach(prop => {
            if (prop in config) {
                this.#config[prop] = config[prop];
            }
        });
		
        return this;
    }
    start() {
		// Starts desktop and mobile exit intent monitoring
        document.addEventListener('mousemove', this.#handleMouseMove, { passive: true });
        document.addEventListener('mouseout', this.#handleMouseOut, { passive: true });
		
        window.addEventListener('touchstart', this.#handleTouchStart, { passive: true });
        window.addEventListener('touchend', this.#handleTouchEnd, { passive: true });
		
        return this;
    }
    stop() {
		// Stops desktop and mobile exit intent monitoring
        document.removeEventListener('mousemove', this.#handleMouseMove);
        document.removeEventListener('mouseout', this.#handleMouseOut);
		
        window.removeEventListener('touchstart', this.#handleTouchStart);
        window.removeEventListener('touchend', this.#handleTouchEnd);
		
        return this;
    }
    #enableTrigger() {
		// Applies user-defined configuration values to the internal config object
        return Date.now() - this.#lastTriggerTime > this.#config.cooldownMs;
    }
    #trigger(source) {
		// Invokes the user callback if the detector is allowed to trigger
        if (!this.#enableTrigger()) {
            return;
        }
		
        this.#lastTriggerTime = Date.now();
		
        this.#config.onExitIntent?.({
            source,
            timestamp: Date.now()
        });
    }
    #resetDesktopState() {
		// Resets desktop mouse tracking state after a detected exit intent
        this.#isMouseInTopZone = false;
        this.#hasMouseMovedInside = false;
        this.#lastMouseY = null;
        this.#isMovingUp = false;
    }
    #onMouseMove(event) {
		// Tracks mouse direction and detects when the pointer enters the top viewport area
        if (this.#lastMouseY !== null) {
            this.#isMovingUp = event.clientY < this.#lastMouseY;
        }
		
        this.#lastMouseY = event.clientY;
        this.#isMouseInTopZone = event.clientY <= this.#config.topZone;
        this.#hasMouseMovedInside = true;
    }
    #onMouseOut(event) {
		// Detects desktop exit intent when the mouse exits the document from the upper area
        const isLeavingDocument = !event.relatedTarget;
		
        if (
            this.#hasMouseMovedInside &&
            this.#isMouseInTopZone &&
            this.#isMovingUp &&
            isLeavingDocument
        ) {
            this.#resetDesktopState();
            this.#trigger('desktop_top_mouseout');
        }
    }
    #onTouchStart(event) {
		// Stores the initial touch position and timestamp for swipe analysis
        if (!event.changedTouches || !event.changedTouches.length) {
            return;
        }
		
        this.#touchStartY = event.changedTouches[0].clientY;
        this.#touchStartTime = Date.now();
    }
    #onTouchEnd(event) {
		// Detects repeated fast upward swipe gestures as mobile exit intent signals
        if (
            this.#touchStartY === null ||
            this.#touchStartTime === null ||
            !event.changedTouches ||
            !event.changedTouches.length
        ) {
            return;
        }
		
        const now = Date.now();
        const touchEndY = event.changedTouches[0].clientY;
		
        const deltaY = this.#touchStartY - touchEndY;
        const duration = now - this.#touchStartTime;
		
        const isFastUpwardSwipe =
            deltaY >= this.#config.mobileSwipeThreshold &&
            duration <= this.#config.mobileSwipeMaxDurationMs;
		
        if (isFastUpwardSwipe) {
            this.#mobileSwipeHits.push(now);
			
            this.#mobileSwipeHits = this.#mobileSwipeHits.filter(
                time => now - time <= this.#config.mobileWindowMs
            );
			
            if (this.#mobileSwipeHits.length >= this.#config.mobileHitsRequired) {
                this.#mobileSwipeHits = [];
                this.#trigger('mobile_repeated_upward_swipe');
            }
        }
		
        this.#touchStartY = null;
        this.#touchStartTime = null;
    }
}

