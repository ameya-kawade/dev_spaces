/**
 * Structured Logger for Image Builder Worker
 */
function formatMessage(tag, message) {
  const timestamp = new Date().toISOString();
  return `[${timestamp}] [${tag}] ${message}`;
}

export const logger = {
  info(tag, message, meta = null) {
    if (meta) {
      console.log(formatMessage(tag, message), JSON.stringify(meta));
    } else {
      console.log(formatMessage(tag, message));
    }
  },
  warn(tag, message, meta = null) {
    if (meta) {
      console.warn(formatMessage(tag, message), JSON.stringify(meta));
    } else {
      console.warn(formatMessage(tag, message));
    }
  },
  error(tag, message, err = null) {
    console.error(formatMessage(tag, message));
    if (err) {
      if (err.stack) {
        console.error(err.stack);
      } else {
        console.error(err);
      }
    }
  }
};
