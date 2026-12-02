// Copy only the allowed fields from an object.
// Use it on req.body so users can't set fields they shouldn't (role, assignedAgent, etc.).
//   const updates = pick(req.body, ['subject', 'description']);
function pick(source, allowedKeys) {
  return allowedKeys.reduce((result, key) => {
    if (source && source[key] !== undefined) result[key] = source[key];
    return result;
  }, {});
}

module.exports = pick;
