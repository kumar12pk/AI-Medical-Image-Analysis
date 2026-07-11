import React, { useState, useEffect } from "react";

const toRad = (x) => (x * Math.PI) / 180;
const haversineDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371000; // meters
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const buildRelevanceScore = (hospital, specialist) => {
  if (!specialist || !specialist.trim()) return 1;
  const query = specialist.toLowerCase().trim();
  const inName = hospital.name.toLowerCase().includes(query) ? 1 : 0;
  const inTypes = (hospital.types || []).join(" ").toLowerCase().includes(query) ? 0.7 : 0;
  const inAddress = (hospital.vicinity || "").toLowerCase().includes(query) ? 0.5 : 0;
  return Math.min(1, inName + inTypes + inAddress);
};

const HospitalFinder = ({ recommendedSpecialists = [] }) => {
  const [location, setLocation] = useState(null);
  const [specialist, setSpecialist] = useState("");
  const [hospitals, setHospitals] = useState([]);
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState("Waiting for user action...");
  const [mapUrl, setMapUrl] = useState("");

  const apiKey = import.meta.env.VITE_GEOAPIFY_API_KEY || "";
  const radiusMeters = 30000; // 30km = 30,000 meters

  const handleGeolocationError = (err) => {
    if (err.code === err.PERMISSION_DENIED) {
      setError("Location permission denied. Please allow location access.");
      setInfo("Permission denied. Cannot determine nearby hospitals without location.");
    } else {
      setError("Unable to retrieve your location. Please refresh and try again.");
      setInfo("Location error.");
    }
    setLoading(false);
  };

  const detectLocation = () => {
    setError(null);
    setInfo("Detecting current location...");
    setLoading(true);

    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setLocation({ lat: latitude, lng: longitude });
        setInfo(`Location detected: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        setLoading(false);
      },
      handleGeolocationError,
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const fetchNearbyHospitals = async () => {
    if (!apiKey) {
      setError("API key not configured.");
      return;
    }

    if (!location) {
      setError("Please detect your location first.");
      return;
    }

    setLoading(true);
    setError(null);
    setInfo("Fetching nearby hospitals...");

    try {
      const query = encodeURIComponent(specialist);
      const placesUrl =
        `https://api.geoapify.com/v2/places?categories=healthcare.hospital` +
        `&filter=circle:${location.lng},${location.lat},${radiusMeters}` +
        `${specialist ? `&text=${query}` : ""}` +
        `&limit=50` +
        `&apiKey=${apiKey}`;

      const response = await fetch(placesUrl);
      if (!response.ok) {
        throw new Error("Geoapify API request failed");
      }

      const data = await response.json();
      if (!Array.isArray(data.features)) {
        throw new Error("Geoapify response missing features");
      }

      const elements = data.features.map((feature) => {
        const props = feature.properties || {};
        const placeLat = props.lat;
        const placeLng = props.lon;
        const distance = placeLat != null && placeLng != null
          ? haversineDistance(location.lat, location.lng, placeLat, placeLng)
          : Number.MAX_SAFE_INTEGER;

        const address = props.formatted || props.address_line2 || props.address_line1 || "Address not available";
        const types = (props.categories || []).map((category) => category.name || "");
        const relevance = buildRelevanceScore({ name: props.name || "Unnamed Hospital", types, vicinity: address }, specialist);

        const rating = props.rate || 0;
        const distanceScore = Math.max(0, 1 - distance / radiusMeters);
        const ratingScore = rating / 5;
        const score = distanceScore * 0.45 + ratingScore * 0.45 + relevance * 0.1;

        return {
          id: props.place_id || props.osm_id || feature.id || `${placeLat}-${placeLng}`,
          name: props.name || "Unnamed Hospital",
          address,
          rating,
          userRatingsTotal: 0,
          location: { lat: placeLat, lng: placeLng },
          distance,
          types,
          openNow: props.opening_hours?.open_now ?? null,
          score,
        };
      });

      const sorted = elements
        .filter((h) => h.distance <= radiusMeters)
        .sort((a, b) => b.score - a.score)
        .slice(0, 30);

      if (sorted.length === 0) {
        setError("No hospitals found matching the criteria.");
        setInfo("No nearby results. Try a broader specialist type or larger radius.");
        setHospitals([]);
      } else {
        setHospitals(sorted);
        setSelectedHospital(sorted[0]);
        setInfo(`${sorted.length} hospitals found. Click a card to highlight on the map.`);
      }

      setLoading(false);
    } catch (fetchError) {
      console.error(fetchError);
      setError(`Hospital search failed: ${fetchError.message}`);
      setLoading(false);
      setInfo("Please try again or verify API key and network.");
    }
  };

  useEffect(() => {
    if (!location || !apiKey || hospitals.length === 0) {
      setMapUrl("");
      return;
    }

    const center = selectedHospital?.location || location;
    const centerParam = `center=lonlat:${center.lng},${center.lat}`;
    const zoom = 12;
    const size = "1024x512";
    const baseUrl = `https://maps.geoapify.com/v1/staticmap?style=osm-carto&${centerParam}&zoom=${zoom}&width=${size.split("x")[0]}&height=${size.split("x")[1]}`;

    const markers = hospitals
      .slice(0, 8)
      .map((hospital, index) => {
        const lat = hospital.location?.lat;
        const lng = hospital.location?.lng;
        if (lat == null || lng == null) return "";
        return `marker=lonlat:${lng},${lat};type:material;color:%23ff0000;size:small`;
      })
      .filter(Boolean)
      .join("&");

    const centerMarker = `marker=lonlat:${center.lng},${center.lat};type:material;color:%230069ce;size:small`;
    const mapSrc = `${baseUrl}&${centerMarker}${markers ? `&${markers}` : ""}&apiKey=${apiKey}`;

    setMapUrl(mapSrc);
  }, [location, hospitals, selectedHospital, apiKey]);

  const handleSelectHospital = (hospital) => {
    setSelectedHospital(hospital);
    setInfo(`Selected ${hospital.name}.`);
  };

  return (
    <section className="bg-white rounded-xl shadow-lg p-6">
      <h2 className="text-2xl font-semibold mb-4">Nearby Hospital Recommendation</h2>

      {!apiKey && (
        <div className="p-4 mb-4 text-sm text-red-700 bg-red-100 rounded-md">
          Please provide a Geoapify API key in <code>VITE_GEOAPIFY_API_KEY</code>.
        </div>
      )}

      <div className="md:grid md:grid-cols-3 gap-4 mb-4">
        <div className="md:col-span-1 space-y-2">
          <label className="block text-sm font-medium">Required Specialist Type (Optional)</label>
          <input
            type="text"
            value={specialist}
            onChange={(e) => setSpecialist(e.target.value)}
            placeholder="Example: cardiologist, neurologist"
            className="w-full rounded-lg border p-2"
          />
          {recommendedSpecialists.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              <span className="text-xs text-gray-500 w-full">Suggested by analysis:</span>
              {recommendedSpecialists.map((spec, i) => (
                <button
                  key={i}
                  onClick={() => setSpecialist(spec)}
                  className="text-xs bg-indigo-100 text-indigo-700 font-medium px-2 py-1 rounded hover:bg-indigo-200 transition-colors"
                >
                  {spec}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="md:col-span-2 flex flex-wrap items-end gap-2">
          <button
            onClick={detectLocation}
            className="rounded-lg bg-blue-600 text-white px-4 py-2 hover:bg-blue-700"
            disabled={loading}
          >
            Detect My Location
          </button>
          <button
            onClick={fetchNearbyHospitals}
            className="rounded-lg bg-green-600 text-white px-4 py-2 hover:bg-green-700"
            disabled={loading || !location}
          >
            Search Nearby Hospitals
          </button>
          <button
            onClick={() => setHospitals([])}
            className="rounded-lg bg-gray-300 text-gray-800 px-4 py-2 hover:bg-gray-400"
          >
            Clear Results
          </button>
        </div>
      </div>

      {loading && <p className="my-3 text-sm text-blue-600">{info}</p>}
      {error && <p className="my-3 text-sm text-red-600">{error}</p>}
      {!error && !loading && <p className="my-3 text-sm text-gray-600">{info}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2">
          <div className="h-72 border rounded-lg overflow-hidden bg-gray-100 flex items-center justify-center">
            {!location && (
              <p className="m-4 text-sm text-gray-500">Map will appear once location is detected.</p>
            )}
            {location && mapUrl && (
              <img
                src={mapUrl}
                alt="Nearby hospitals map"
                className="object-cover w-full h-full"
              />
            )}
          </div>
        </div>

        <div className="lg:col-span-1 overflow-y-auto h-72 border rounded-lg p-2">
          <h3 className="font-semibold mb-2">Top Hospitals</h3>
          {!hospitals.length && <p className="text-sm text-gray-500">No hospitals loaded yet.</p>}
          <ul className="space-y-2">
            {hospitals.map((hospital) => (
              <li key={hospital.id}>
                <article
                  onClick={() => handleSelectHospital(hospital)}
                  className={`p-2 rounded-lg border cursor-pointer transition ${
                    selectedHospital?.id === hospital.id
                      ? "bg-blue-50 border-blue-400"
                      : "bg-white border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <h4 className="font-bold text-sm">{hospital.name}</h4>
                  <p className="text-xs text-gray-600">{hospital.address}</p>
                  <p className="text-xs text-gray-700 mt-1">{(hospital.distance / 1000).toFixed(2)} km • Rating {hospital.rating || "N/A"} ({hospital.userRatingsTotal})</p>
                  <div className="mt-2 flex gap-2">
                    <a
                      className="text-xs text-blue-600 underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.google.com/maps/dir/?api=1&destination=${hospital.location.lat},${hospital.location.lng}&origin=${location?.lat},${location?.lng}&travelmode=driving`}
                    >
                      Navigate
                    </a>
                    <a
                      className="text-xs text-indigo-600 underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hospital.name)}`}
                    >
                      View
                    </a>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default HospitalFinder;
