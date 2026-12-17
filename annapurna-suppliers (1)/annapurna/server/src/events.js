const adminStreams = new Set();

export function registerAdminStream(res) {
  adminStreams.add(res);
  res.on('close', () => adminStreams.delete(res));
}

export function broadcastAdminEvent(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of adminStreams) {
    try {
      res.write(payload);
    } catch {
      adminStreams.delete(res);
    }
  }
}
