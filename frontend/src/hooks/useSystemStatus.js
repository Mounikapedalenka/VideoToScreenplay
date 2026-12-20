import {
  useEffect,
  useState,
} from "react";

import {
  getApiHealth,
  getDatabaseHealth,
} from "../services/dashboardService.js";


function classifyDatabaseHealth(data) {

  const connected =
    data?.connected
    ?? data?.database?.connected;

  const status = String(

    data?.status

    ?? data?.database?.status

    ?? data?.database_status

    ?? ""

  ).toLowerCase();


  if (

    connected === false

    || [

      "disconnected",
      "unavailable",
      "unhealthy",
      "error",
      "failed",
      "degraded",

    ].includes(status)

  ) {

    return "unavailable";
  }


  if (

    connected === true

    || [

      "connected",
      "healthy",

    ].includes(status)

  ) {

    return "connected";
  }

  return "unknown";
}


export default function useSystemStatus() {

  const [system, setSystem] = useState({

    api: "checking",

    database: "checking",

    checkedAt: null,

  });


  useEffect(() => {

    let active = true;

    let busy = false;

    let controller = null;


    async function checkSystem() {

      if (busy) {

        return;
      }

      busy = true;

      controller = new AbortController();

      try {

        const [

          apiResult,

          databaseResult,

        ] = await Promise.allSettled([

          getApiHealth(
            controller.signal
          ),

          getDatabaseHealth(
            controller.signal
          ),

        ]);


        if (!active) {

          return;
        }


        setSystem({

          api:

            apiResult.status === "fulfilled"

              ? "reachable"

              : "unavailable",


          database:

            databaseResult.status === "fulfilled"

              ? classifyDatabaseHealth(
                  databaseResult.value
                )

              : "unavailable",


          checkedAt: new Date(),

        });

      } finally {

        busy = false;
      }
    }


    // Check immediately when the application loads.

    checkSystem();


    // Check system connectivity every 30 seconds.

    const timer = window.setInterval(

      checkSystem,

      30000

    );


    // Clean up when the component unmounts.

    return () => {

      active = false;

      controller?.abort();

      window.clearInterval(timer);

    };

  }, []);


  return system;
}