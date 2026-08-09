// Server component on purpose: the capture archive is ~2MB and is read here,
// on the server, so only the 7KB index it hands to the shell crosses into the
// client. The payloads themselves stream in later as a lazy chunk.

import { FOUNDRY } from "@/lib/foundry";
import { Shell } from "@/components/x/Shell";
import { toCaptureIndex } from "@/components/x/x-data";

export default function InsideXPage() {
  return <Shell captures={toCaptureIndex(FOUNDRY)} />;
}
