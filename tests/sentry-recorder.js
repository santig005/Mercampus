// Runs the app's own init code against the real SDK, with the transport
// replaced by one that keeps what would have been sent. Nothing here opens a
// connection to Sentry; the DSN is invented and `.invalid` never resolves.

export const FAKE_DSN = 'https://publickey@o0.ingest.example.invalid/1';

export const envelopes = [];

export function withRecordingTransport(sdk) {
  return {
    ...sdk,
    init: options =>
      sdk.init({
        ...options,
        transport: transportOptions =>
          sdk.createTransport(transportOptions, async ({ body }) => {
            envelopes.push(typeof body === 'string' ? body : new TextDecoder().decode(body));
            return { statusCode: 200 };
          }),
      }),
  };
}

/** The `type` of every item sent, from the header line that precedes it. */
export const sentItemTypes = () =>
  envelopes.flatMap(envelope =>
    envelope
      .split('\n')
      .slice(1)
      .filter((line, index) => index % 2 === 0 && line)
      .map(line => JSON.parse(line).type)
  );

export const sentEvents = () =>
  envelopes
    .map(envelope => envelope.split('\n'))
    .filter(lines => JSON.parse(lines[1]).type === 'event')
    .map(lines => JSON.parse(lines[2]));

// Invented values. Each one is something the app really handles.
export const PII = {
  email: 'ana.gomez@uni.example',
  encodedEmail: 'ana.gomez%40uni.example',
  name: 'Ana Gomez',
  phone: '3001234567',
  ip: '190.24.7.9',
  cookie: 'cookie-value-abc',
  bearer: 'bearer-value-abc',
  body: 'body-value-abc',
  search: 'search-value-abc',
  clerkId: 'user_2abcDEFghiJKLmnoPQRstuVWXyz',
  mongoId: '65f1a2b3c4d5e6f708192a3b',
};

export const leaked = () => {
  const sent = envelopes.join('\n');
  return Object.keys(PII).filter(key => sent.includes(PII[key]));
};
