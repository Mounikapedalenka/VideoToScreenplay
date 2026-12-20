import {
  Routes,
  Route,
  Navigate,
  Link,
  useParams,
} from "react-router-dom";

import {
  ArrowLeft,
} from "lucide-react";

import AppLayout from
  "./layouts/AppLayout.jsx";

import DashboardPage from
  "./pages/Dashboard.jsx";

import ProjectsPage from
  "./pages/ProjectsPage.jsx";

import UploadPage from
  "./pages/UploadPage.jsx";

import VideoDetailsPage from
  "./pages/VideoDetailsPage.jsx";

import NotFoundPage from
  "./pages/NotFoundPage.jsx";

import "./styles/dashboard.css";


function VideoWorkspacePage() {

  const { videoId } = useParams();

  return (

    <div className="sv-workspace">

      <Link

        to="/projects"

        className="sv-back-link"
      >

        <ArrowLeft size={17} />

        Back to project history

      </Link>

      <VideoDetailsPage
        key={videoId}
      />

    </div>
  );
}


function LegacyProjectRedirect() {

  const { videoId } = useParams();

  if (!videoId) {

    return (
      <Navigate
        to="/projects"
        replace
      />
    );
  }

  return (

    <Navigate

      to={
        `/videos/${encodeURIComponent(videoId)}`
      }

      replace

    />
  );
}


export default function App() {

  return (

    <Routes>

      <Route element={<AppLayout />}>

        {/* Dashboard */}

        <Route

          index

          element={<DashboardPage />}

        />


        {/* Video upload */}

        <Route

          path="upload"

          element={<UploadPage />}

        />


        {/* Project history */}

        <Route

          path="projects"

          element={<ProjectsPage />}

        />


        {/* Video processing workspace */}

        <Route

          path="videos/:videoId"

          element={<VideoWorkspacePage />}

        />


        {/* Compatibility with previous routes */}

        <Route

          path="dashboard"

          element={
            <Navigate
              to="/"
              replace
            />
          }

        />

        <Route

          path="history"

          element={
            <Navigate
              to="/projects"
              replace
            />
          }

        />

        <Route

          path="videos"

          element={
            <Navigate
              to="/projects"
              replace
            />
          }

        />

        <Route

          path="projects/:videoId"

          element={<LegacyProjectRedirect />}

        />

        <Route

          path="video/:videoId"

          element={<LegacyProjectRedirect />}

        />

        <Route

          path="video-details/:videoId"

          element={<LegacyProjectRedirect />}

        />


        {/* Invalid route */}

        <Route

          path="*"

          element={<NotFoundPage />}

        />

      </Route>

    </Routes>
  );
}