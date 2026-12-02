import type { NextFunction, Request, Response } from 'express';
import { ulid } from 'ulid';

export const REQUEST_ID_HEADER = 'x-request-id';

/** 요청마다 requestId를 붙인다. 로드밸런서·클라이언트가 보낸 값이 있으면 그대로 쓴다. */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header(REQUEST_ID_HEADER);
  req.requestId = incoming && incoming.length <= 128 ? incoming : ulid();
  res.setHeader(REQUEST_ID_HEADER, req.requestId);
  next();
}
