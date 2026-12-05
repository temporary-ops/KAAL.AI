import { Modal } from "./kit";
import { ModelSetupCard } from "./ModelSetupCard";

/** Quick access to the local AI settings from anywhere. */
export function AISettingsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <Modal open={isOpen} onClose={onClose} title="Local AI" description="Runs on this computer. Nothing leaves it." width="md">
      <ModelSetupCard />
    </Modal>
  );
}
