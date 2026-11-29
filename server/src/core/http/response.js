export function buildEnvelope({ success = true, data = null, meta = {} } = {}) {
  return {
    success,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  };
}

export function sendSuccess(req, res, data, statusCode = 200, extraMeta = {}) {
  const meta = {
    ...(req.id ? { requestId: req.id } : {}),
    ...extraMeta,
  };

  return res.status(statusCode).json(
    buildEnvelope({
      success: true,
      data,
      meta,
    }),
  );
}

export function sendCreated(
  req,
  res,
  data,
  locationUrl = null,
  extraMeta = {},
) {
  if (locationUrl) {
    res.location(locationUrl);
  }

  return sendSuccess(req, res, data, 201, extraMeta);
}

export function sendPaginated(req, res, items, paginationMeta, extraMeta = {}) {
  return sendSuccess(req, res, items, 200, {
    pagination: paginationMeta,
    ...extraMeta,
  });
}

export function sendNoContent(res) {
  return res.status(204).end();
}

export function responseEnvelopeMiddleware(req, res, next) {
  res.sendSuccess = (data, statusCode = 200, extraMeta = {}) =>
    sendSuccess(req, res, data, statusCode, extraMeta);

  res.sendCreated = (data, locationUrl = null, extraMeta = {}) =>
    sendCreated(req, res, data, locationUrl, extraMeta);

  res.sendPaginated = (items, paginationMeta, extraMeta = {}) =>
    sendPaginated(req, res, items, paginationMeta, extraMeta);

  res.sendNoContent = () => sendNoContent(res);

  next();
}
