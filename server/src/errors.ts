export class ServiceError extends Error {
  constructor(
    message: string,
    readonly status = 422,
    readonly code = 'INVALID_INPUT',
  ) {
    super(message);
  }
}
export function amapError(code?: string) {
  if (
    [
      '10003',
      '10004',
      '10010',
      '10019',
      '10020',
      '10021',
      '10029',
      '10044',
      '10045',
      '10046',
      '10047',
    ].includes(code || '')
  )
    return new ServiceError('高德查询次数达到限制。请稍后再试，或先体验示例和手算路线。', 429, 'LIMIT');
  if (['10001', '10002', '10005', '10007', '10009', '10012'].includes(code || ''))
    return new ServiceError('高德服务暂未获授权。请切换到示例或手算路线。', 503, 'NOT_CONFIGURED');
  return new ServiceError(
    '高德服务暂时没有响应，请稍后重试。不会替换为其他地点的数据。',
    502,
    'UPSTREAM',
  );
}
