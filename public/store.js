// Talks to the backend. Every call gives back the new plan, or { error }.
async function call(method, path, body) {
  try {
    const response = await fetch(path, { method, body: body && JSON.stringify(body) });
    return await response.json();
  } catch {
    return { error: 'The server is not answering. Is "node server.js" running?' };
  }
}

export const store = {
  place: 'Saved in data.csv',
  load: () => call('GET', '/api/plan'),
  add: (row) => call('POST', '/api/orders', row),
  remove: (order) => call('DELETE', `/api/orders/${order.line}?at=${order.at}`),
};
