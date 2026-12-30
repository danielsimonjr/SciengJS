/** The pinned Mermaid version. It equals the exact devDependency of the repository. */
export const MERMAID_VERSION = "11.17.2";
/** The SHA-256 of the pinned Mermaid build. The client refuses a local copy with other bytes. */
export const MERMAID_SHA256 = "581ed7d74bd9048d0e3a91363927d72ef22942d7722546b27f7cc29e35390eb8";
/** The file of the pinned Mermaid build inside the assets folder. The build copies it there. */
export const MERMAID_FILE = "mermaid.min.js";
/** The address that a page names for the pinned Mermaid build. The client answers it from the assets folder. */
export const MERMAID_CDN_URL = `https://cdn.jsdelivr.net/npm/mermaid@${MERMAID_VERSION}/dist/mermaid.min.js`;

/** One pinned build that a page may name. The client fulfils its exact URL from the local file. */
export interface PinnedAsset {
  url: string;
  file: string;
  mime: string;
}

/** The pinned builds of the engine. Each entry names the URL of the CDN and the local file. */
export const PINNED_ASSETS: readonly PinnedAsset[] = [
  { url: MERMAID_CDN_URL, file: MERMAID_FILE, mime: "application/javascript" },
];

/** The pinned Plotly Basic version. It equals the exact devDependency plotly.js-basic-dist-min of the repository. */
export const PLOTLY_VERSION = "4.3.1";
/** The SHA-256 of the pinned Plotly Basic build, in hex. */
export const PLOTLY_SHA256 = "ca71d82704e1e7fbc7cd0b8813845b048bbb0f56e4dae66188d2be2dc3f1f9aa";
/** The Subresource Integrity value of the pinned Plotly Basic build. The browser refuses other bytes. */
export const PLOTLY_SRI = "sha256-ynHYJwTh5/vHzQuIE4RbBIu7D1bk2uZhiNK+LcPx+ao=";
/** The address that a plot page names for the pinned Plotly Basic build. */
export const PLOTLY_CDN_URL = `https://cdn.jsdelivr.net/npm/plotly.js-basic-dist-min@${PLOTLY_VERSION}/plotly-basic.min.js`;

/** The version of the standalone fourJS Math package in the lockfile. */
export const FOURJS_VERSION = "0.3.1";
/** Each module URL starts with the exact package version. */
export const FOURJS_CDN_BASE = `https://cdn.jsdelivr.net/npm/@danielsimonjr/fourjs-math@${FOURJS_VERSION}/`;

/** The local and browser integrity checks of one viewer module. */
export interface FourJSModule extends PinnedAsset {
  path: string;
  sha256: string;
  sri: string;
}

/** The four viewer imports and all their relative imports. Run pins:sync after a version change. */
export const FOURJS_MODULES: readonly FourJSModule[] = [
  { path: "dist/box3.js", sha256: "83ec8160cdbca4ae1a1c35910e43cec809ac98975b49a43da99d49464f6c32c5", sri: "sha256-g+yBYM28pK4aHDWRDkPOyAmsmJdbSaQ9qZ1JRk9sMsU=" },
  { path: "dist/matrix4.js", sha256: "9c109f4cd602a6c465be7e0947726f8f8f0e4bd7f657157193cc4f467b5c628c", sri: "sha256-nBCfTNYCpsRlvn4JR3Jvj48OS9f2VxVxk8xPRntcYow=" },
  { path: "dist/spherical.js", sha256: "3bd63980d197ed6756cb20ca70d6498803d57e9645d868a233f828cdfccd4c02", sri: "sha256-O9Y5gNGX7WdWyyDKcNZJiAPVfpZF2GiiM/gozfzNTAI=" },
  { path: "dist/vector3.js", sha256: "99986c71379ffb5b46d80652bbc88d0c532ba5e08823ec25d9d9e895fc2f45a1", sri: "sha256-mZhscTef+1tG2AZSu8iNDFMrpeCII+wl2dnolfwvRaE=" },
  { path: "dist/vector-angle.js", sha256: "d5ac9958d31398b4e732fffe380edb30eef26d75bc19700fcb72ff4989dc8279", sri: "sha256-1ayZWNMTmLTnMv/+OA7bMO7ybXW8GXAPy3L/SYncgnk=" },
  { path: "dist/alloc-counter.js", sha256: "77a0b1da2d634eedc65f8118e0875a9f45cda3dd52ee3570af871760b3351574", sri: "sha256-d6Cx2i1jTu3GX4EY4Idan0XNo91S7jVwr4cXYLM1FXQ=" },
  { path: "dist/project-point.js", sha256: "6fa7ef221dc6bfb4030b0a633711c7b45fba7d9ed737dd4aed0fb0f8df828ce1", sri: "sha256-b6fvIh3Gv7QDCwpjNxHHtF+6fZ7XN91K7Q+w+N+CjOE=" },
  { path: "dist/quaternion.js", sha256: "04ed64273aa083f35a4d4e99658db50ee2bba7dc3374a9a1d886cbfba9d3c665", sri: "sha256-BO1kJzqgg/NaTU6ZZY21DuK7p9wzdKmh2IbL+6nTxmU=" },
].map((pin) => ({
  ...pin,
  url: FOURJS_CDN_BASE + pin.path,
  file: pin.path.replace("dist/", "fourjs."),
  mime: "text/javascript",
}));
