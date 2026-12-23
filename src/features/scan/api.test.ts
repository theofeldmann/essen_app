import { requestScan } from './api';

test('Zu große Anfragen gehen gar nicht erst raus', async () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('weg'));
  const images = Array.from({ length: 5 }, () => 'A'.repeat(900_000));
  await expect(requestScan('https://example.com', 'code', { images, text: '' })).rejects.toMatchObject({ reason: 'too_large' });
  expect(fetchMock).not.toHaveBeenCalled();
  await expect(requestScan('https://example.com', 'code', { images: images.slice(0, 4), text: 'ü'.repeat(12_000) })).rejects.toMatchObject({ reason: 'unreachable' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockRestore();
});
