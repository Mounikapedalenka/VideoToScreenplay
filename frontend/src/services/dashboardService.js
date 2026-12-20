import api from "./api.js";


function unwrapResponse(response) {

  if (response.data?.success === false) {

    throw new Error(
      response.data.message || "Request failed"
    );
  }

  return response.data?.data ?? response.data;
}


// Get all video projects

export async function getProjects({

  page = 1,

  limit = 12,

  signal,

} = {}) {

  const response = await api.get(

    "/videos",

    {
      params: {
        page,
        limit,
      },

      signal,
    }
  );

  const data = unwrapResponse(response);

  const items = Array.isArray(data)

    ? data

    : data?.items ?? data?.videos;


  if (!Array.isArray(items)) {

    throw new Error(
      "Invalid video list response from backend."
    );
  }


  const rawTotal = (

    data?.total

    ?? data?.total_count

    ?? data?.pagination?.total

  );


  const total = (

    Number.isInteger(rawTotal)

    && rawTotal >= 0

  )

    ? rawTotal

    : null;


  const rawTotalPages = (

    data?.total_pages

    ?? data?.pagination?.total_pages

  );


  const totalPages = (

    Number.isInteger(rawTotalPages)

    && rawTotalPages >= 0

  )

    ? Math.max(1, rawTotalPages)

    : total !== null

      ? Math.max(
          1,
          Math.ceil(total / limit)
        )

      : null;


  return {

    items,

    total,

    page,

    limit,

    totalPages,

    hasNext: totalPages !== null

      ? page < totalPages

      : items.length === limit,

  };
}


// Check FastAPI backend status

export async function getApiHealth(signal) {

  const response = await api.get(

    "/health",

    {
      signal,

      timeout: 10000,
    }
  );

  return unwrapResponse(response);
}


// Check MongoDB connection status

export async function getDatabaseHealth(signal) {

  const response = await api.get(

    "/database/health",

    {
      signal,

      timeout: 10000,
    }
  );

  return unwrapResponse(response);
}