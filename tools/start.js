import { serve } from "./dev.js";
const server = await serve(Number(process.env.PORT || 3000));
console.log("TravelHub runs at http://127.0.0.1:" + server.address().port);
