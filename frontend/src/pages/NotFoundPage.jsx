import {
  Link,
} from "react-router-dom";

import {
  FileQuestion,
  ArrowLeft,
} from "lucide-react";


export default function NotFoundPage() {

  return (

    <section className="sv-page-state sv-not-found">

      <div className="sv-not-found-icon">

        <FileQuestion size={48} />

      </div>

      <h1>Page not found</h1>

      <p>

        The page you requested does not exist
        or may have been moved.

      </p>

      <Link

        to="/"

        className="
          sv-button
          sv-button-primary
        "
      >

        <ArrowLeft size={18} />

        Back to dashboard

      </Link>

    </section>
  );
}