export * from "./index.default.js"

export { AssetsManagerWeb } from "./Managers/AssetsManager.web.js";

import { SetImageEncoder } from "./Exporters/Texture2D";
import { rgbaToDataURLWeb } from "./Exporters/exportWeb";
SetImageEncoder(rgbaToDataURLWeb);