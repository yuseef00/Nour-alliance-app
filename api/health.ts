import {
  handleHealthRequest,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from './_lib/nourAiServer';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  await handleHealthRequest(req, res);
}
