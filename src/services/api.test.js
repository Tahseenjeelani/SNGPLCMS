// src/services/api.test.js
import { api, ApiError, UNAUTHORIZED_EVENT, tokenStore } from './api';

function jsonResponse(body, status = 200) {
    return Promise.resolve({
        ok: status >= 200 && status < 300,
        status,
        json: () => Promise.resolve(body)
    });
}

// Reloads the module so a different REACT_APP_API_URL is picked up.
function loadApi(baseUrl) {
    jest.resetModules();
    if (baseUrl === undefined) {
        delete process.env.REACT_APP_API_URL;
    } else {
        process.env.REACT_APP_API_URL = baseUrl;
    }
    // eslint-disable-next-line global-require
    return require('./api').api;
}

afterEach(() => {
    delete process.env.REACT_APP_API_URL;
    jest.resetModules();
    tokenStore.clear();
});

describe('API base URL', () => {
    test.each([
        [undefined, '/api/complaints'],
        ['', '/api/complaints'],
        ['/api', '/api/complaints'],
        ['/api/', '/api/complaints'],
        ['https://api.example.com', 'https://api.example.com/api/complaints'],
        ['https://api.example.com/', 'https://api.example.com/api/complaints'],
        ['https://api.example.com/api', 'https://api.example.com/api/complaints'],
        ['https://api.example.com/api/', 'https://api.example.com/api/complaints']
    ])('REACT_APP_API_URL=%p requests %s', async (raw, expected) => {
        const client = loadApi(raw);
        global.fetch = jest.fn(() => jsonResponse([]));

        await client.getComplaints();

        expect(global.fetch.mock.calls[0][0]).toBe(expected);
    });
});

describe('requests', () => {
    test('path parameters are URL-encoded', async () => {
        global.fetch = jest.fn(() => jsonResponse({}));

        await api.getComplaint('01/07/2026');
        await api.setStockVerification('MASONRY|cement|Bags', { verifiedDate: '2026-12-07' });

        expect(global.fetch.mock.calls[0][0]).toBe('/api/complaints/01%2F07%2F2026');
        expect(global.fetch.mock.calls[1][0]).toBe('/api/stock/verifications/MASONRY%7Ccement%7CBags');
        expect(global.fetch.mock.calls[1][1].method).toBe('PUT');
    });

    test('the stored token is sent as a bearer header', async () => {
        tokenStore.set('token-1');
        global.fetch = jest.fn(() => jsonResponse([]));

        await api.getIssues();

        expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token-1');
    });

    test('a failed request becomes an ApiError carrying the server message', async () => {
        global.fetch = jest.fn(() => jsonResponse({ message: 'Insufficient stock for Cement' }, 400));

        await expect(api.createIssue({})).rejects.toMatchObject({
            name: 'ApiError',
            message: 'Insufficient stock for Cement',
            status: 400
        });
        expect(new ApiError('x', 409)).toBeInstanceOf(Error);
    });

    test('a 401 clears the token and announces the sign-out', async () => {
        tokenStore.set('token-1');
        global.fetch = jest.fn(() => jsonResponse({ message: 'Invalid token' }, 401));
        const listener = jest.fn();
        window.addEventListener(UNAUTHORIZED_EVENT, listener);

        await expect(api.getComplaints()).rejects.toThrow('Invalid token');

        window.removeEventListener(UNAUTHORIZED_EVENT, listener);
        expect(listener).toHaveBeenCalledTimes(1);
        expect(tokenStore.get()).toBeNull();
    });

    test('a wrong password does not sign the user out', async () => {
        tokenStore.set('token-1');
        global.fetch = jest.fn(() => jsonResponse({ message: 'Invalid email or password' }, 401));
        const listener = jest.fn();
        window.addEventListener(UNAUTHORIZED_EVENT, listener);

        await expect(api.login('a@b.c', 'wrong')).rejects.toThrow('Invalid email or password');

        window.removeEventListener(UNAUTHORIZED_EVENT, listener);
        expect(listener).not.toHaveBeenCalled();
        expect(tokenStore.get()).toBe('token-1');
    });

    test('a network failure is reported in plain language', async () => {
        global.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));

        await expect(api.getStock()).rejects.toThrow('Cannot reach the server');
    });
});
