import { app } from "./app.js";
import { config } from "./config.js";
app.listen(Number(config.PORT), () => {
    console.log(`API listening on http://localhost:${config.PORT}`);
});
