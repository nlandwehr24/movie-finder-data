const express = require("express");
const morgan = require("morgan");
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const app = express();
const ENV_PATH = path.join(__dirname, "..", ".env");
const OMDB_URL = "http://www.omdbapi.com/";
const msDay = 24 * 60 * 60 * 1000;
const cache = {};
const apiKey = loadApiKey();
const omdbClient = axios.create();

axios.create = () => omdbClient;

app.use(morgan("dev"));

function getEnvApiKey() {
  return process.env.API_KEY || process.env.OMDB_API_KEY || null;
}

function loadApiKey() {
  const envApiKey = getEnvApiKey();
  if (envApiKey) {
    return envApiKey;
  }

  try {
    const envContents = fs.readFileSync(ENV_PATH, "utf8");
    const apiKeyLine = envContents
      .split(/\r?\n/)
      .find(
        (line) =>
          line.trim().startsWith("API_KEY=") ||
          line.trim().startsWith("OMDB_API_KEY="),
      );

    if (!apiKeyLine) {
      return null;
    }

    const rawValue = apiKeyLine.split("=")[1];
    return (rawValue || "").trim() || null;
  } catch (error) {
    return null;
  }
}

function getCacheKey(query) {
  if (query.i) {
    return `i:${query.i}`;
  }

  if (query.t) {
    return `t:${query.t.toLowerCase()}`;
  }

  return null;
}

function isFresh(entry) {
  return entry && Date.now() - entry.cachedAt < msDay;
}

app.get("/", async (req, res) => {
  const cacheKey = getCacheKey(req.query);

  if (!cacheKey) {
    return res.status(400).json({ error: "A movie id or title is required." });
  }

  if (!apiKey) {
    return res.status(500).json({ error: "OMDb API key is not configured." });
  }

  const cachedEntry = cache[cacheKey];
  if (isFresh(cachedEntry)) {
    return res.json(cachedEntry.data);
  }

  try {
    const response = await omdbClient.get(OMDB_URL, {
      params: {
        ...req.query,
        apiKey,
      },
    });

    cache[cacheKey] = {
      data: response.data,
      cachedAt: Date.now(),
    };

    return res.json(response.data);
  } catch (error) {
    return res.status(500).json({ error: "Unable to fetch movie data." });
  }
});

module.exports = app;
