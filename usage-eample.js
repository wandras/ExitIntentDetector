// Usage:
const exitIntentDetector = new wa.ExitIntentDetector({
    onExitIntent(eventData) {
        console.log('Exit intent detected:', eventData);
        // do whatever is needed...
    }
});

exitIntentDetector.start();
