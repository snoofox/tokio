class EmbedError(Exception):
    """Base exception for all embed project errors."""


class InferenceError(EmbedError):
    """Raised when the ONNX inference service encounters an error or returns a failure."""


class PollerError(EmbedError):
    """Raised when the background database poller encounters an error."""


class InvalidEnvelopeError(EmbedError):
    """Raised when a malformed ZMQ envelope or payload is received."""
