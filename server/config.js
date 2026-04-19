require("dotenv").config();

const configEnvVarMap = {
  gmApiKey: "GM_API_KEY",
  gaTag: "GA_TAG",
  apiKey: "API_KEY",
  userToken: "USER_TOKEN",
};

const getConfig = () => {
  let config = {};
  Object.keys(configEnvVarMap).forEach((key) => {
    const fallbackNames = {
      gmApiKey: ["GOOGLE_MAPS_API_KEY"],
      userToken: ["MYMIZU_USER_TOKEN"],
    };
    const primaryName = configEnvVarMap[key];
    const val =
      process.env[primaryName] ||
      fallbackNames[key]?.map((name) => process.env[name]).find(Boolean);
    if (val) {
      config[key] = val;
    }
  });

  return config;
};

export default getConfig();
