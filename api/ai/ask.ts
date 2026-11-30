import {
  handleAskRequest,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../_lib/nourAiServer';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  await handleAskRequest(req, res);
}
