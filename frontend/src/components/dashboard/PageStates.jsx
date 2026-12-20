import {

  AlertCircle,

  FolderOpen,

  RefreshCw,

} from "lucide-react";

// ======================================
// Loading state
// ======================================

export function LoadingState({

  message = "Loading projects...",

}) {

  return (

    <div

      className="sv-page-state"

      role="status"

      aria-live="polite"
    >

      <RefreshCw

        size={28}

        className="sv-spinner"

      />

      <h3>

        {message}

      </h3>

    </div>
  );
}

// ======================================
// Error state
// ======================================

export function ErrorState({

  message,

  onRetry,

}) {

  return (

    <div

      className="
        sv-page-state
        sv-error-state
      "

      role="alert"
    >

      <AlertCircle size={32} />

      <h3>

        Unable to load data

      </h3>

      <p>

        {message}

      </p>

      {onRetry && (

        <button

          type="button"

          className="
            sv-button
            sv-button-secondary
          "

          onClick={onRetry}
        >

          <RefreshCw size={16} />

          Try again

        </button>

      )}

    </div>
  );
}

// ======================================
// Empty state
// ======================================

export function EmptyState({

  title = "No projects found",

  description = (
    "Upload an MP4 video to create your first project."
  ),

  action = null,

}) {

  return (

    <div className="sv-page-state">

      <FolderOpen size={36} />

      <h3>

        {title}

      </h3>

      <p>

        {description}

      </p>

      {action}

    </div>
  );
}