from enum import Enum

class VideoStatus(str, Enum):

    REGISTERED = "registered"

    UPLOADED = "uploaded"

    QUEUED = "queued"

    PROCESSING = "processing"

    COMPLETED = "completed"

    FAILED = "failed"

class JobStatus(str, Enum):

    PENDING = "pending"

    RUNNING = "running"

    COMPLETED = "completed"

    FAILED = "failed"

    CANCELLED = "cancelled"

class ProcessingStage(str, Enum):

    PENDING = "pending"

    VIDEO_PREPROCESSING = "video_preprocessing"

    SCENE_DETECTION = "scene_detection"

    OBJECT_DETECTION = "object_detection"

    OBJECT_TRACKING = "object_tracking"

    VIDEO_UNDERSTANDING = "video_understanding"

    AUDIO_EXTRACTION = "audio_extraction"

    SPEECH_TRANSCRIPTION = "speech_transcription"

    DATA_INTEGRATION = "data_integration"

    SCREENPLAY_GENERATION = "screenplay_generation"

    SCREENPLAY_VALIDATION = "screenplay_validation"

    COMPLETED = "completed"

class ScreenplayStatus(str, Enum):

    DRAFT = "draft"

    VALIDATED = "validated"

    FINALIZED = "finalized"