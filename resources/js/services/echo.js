import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { getCsrfToken } from './api';

let echoInstance = null;

export const getEcho = () => {
    if (typeof window === 'undefined') return null;

    if (echoInstance) {
        return echoInstance;
    }

    const key = import.meta.env.VITE_REVERB_APP_KEY;
    if (!key) {
        return null;
    }

    window.Pusher = Pusher;

    const scheme = import.meta.env.VITE_REVERB_SCHEME || 'http';
    const useTLS = scheme === 'https';
    const host = import.meta.env.VITE_REVERB_HOST || window.location.hostname;
    const port = Number(import.meta.env.VITE_REVERB_PORT || (useTLS ? 443 : 8080));

    try {
        echoInstance = new Echo({
            broadcaster: 'reverb',
            key,
            wsHost: host,
            wsPort: port,
            wssPort: port,
            forceTLS: useTLS,
            enabledTransports: ['ws', 'wss'],
            authEndpoint: '/broadcasting/auth',
            auth: {
                headers: {
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'X-Requested-With': 'XMLHttpRequest',
                },
            },
        });
    } catch (err) {
        console.warn('Echo initialization failed, using resilient fallback sync:', err);
        echoInstance = null;
    }

    return echoInstance;
};

export const subscribeConnectionState = (callback) => {
    const echo = getEcho();
    const pusher = echo?.connector?.pusher;
    if (!pusher?.connection) {
        callback('unavailable');
        return () => {};
    }

    const handleStateChange = (states) => {
        callback(states.current);
    };

    callback(pusher.connection.state || 'connecting');
    pusher.connection.bind('state_change', handleStateChange);

    return () => {
        pusher.connection.unbind('state_change', handleStateChange);
    };
};

export default getEcho;
