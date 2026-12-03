import { MeshGradient } from "@/components/background/GradientMesh";

export default function TeamPage() {
  return (
    <>
      <div className="fixed inset-0 -z-10"><MeshGradient /></div>
      <main className="min-h-screen pt-24 pb-16" />
    </>
  );
}
