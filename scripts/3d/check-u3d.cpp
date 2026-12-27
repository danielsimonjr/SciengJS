// Linux integration test for the pinned Universal 3D reference reader.
// The shell driver runs one file per process to isolate IFX scene state.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cwchar>
#include <string>
#include <vector>

#define IFX_INIT_GUID
#include "IFXCoreCIDs.h"
#include "IFXSceneGraph.h"
#include "IFXView.h"
#include "IFXLight.h"
#include "IFXNode.h"
#include "IFXUnknown.h"
#include "IFXCoreServices.h"
#include "IFXGUID.h"
#include "IFXCOM.h"
#include "IFXAuthorMesh.h"
#include "IFXAuthorCLODResource.h"
#include "IFXLoadManager.h"
#include "IFXImportingCIDs.h"
#include "IFXStdio.h"
#include "IFXMaterialResource.h"
#include "IFXLightResource.h"
#include "IFXPalette.h"
#include "IFXReadBuffer.h"

#define CHECK(expr) do { if (!(expr)) { \
    std::fprintf(stderr, "line %d: check failed: %s\n", __LINE__, #expr); \
    std::exit(1); \
} } while (false)
#define OK(expr) do { IFXRESULT result_ = (expr); if (IFXFAILURE(result_)) { \
    std::fprintf(stderr, "line %d: %s failed (0x%08x)\n", __LINE__, #expr, unsigned(result_)); \
    std::exit(1); \
} } while (false)

static void expectNear(double actual, double expected) {
    if (std::abs(actual - expected) <= 1e-6 * (1 + std::abs(expected))) return;
    std::fprintf(stderr, "expected %g, got %g\n", expected, actual);
    std::exit(1);
}

template<class T>
static T* lookup(IFXSceneGraph* scene, IFXSceneGraph::EIFXPalette kind,
                 const wchar_t* name, IFXREFIID iid) {
    IFXPalette* palette = nullptr;
    OK(scene->GetPalette(kind, &palette));
    U32 id;
    OK(palette->Find(name, &id));
    T* result = nullptr;
    OK(palette->GetResourcePtr(id, iid, (void**)&result));
    palette->Release();
    CHECK(result);
    return result;
}

struct Bounds {
    double low[3] = {INFINITY, INFINITY, INFINITY};
    double high[3] = {-INFINITY, -INFINITY, -INFINITY};
    U32 faces = 0;
    U32 materials = 0;
    bool red = false;
    bool blue = false;
};

static void checkModel(IFXSceneGraph* scene, U32 index, Bounds& bounds) {
    wchar_t name[64];
    std::swprintf(name, 64, L"Model%u", unsigned(index));
    auto resource = lookup<IFXAuthorCLODResource>(
        scene, IFXSceneGraph::GENERATOR, name, IID_IFXAuthorCLODResource);
    IFXAuthorCLODMesh* mesh = nullptr;
    OK(resource->GetAuthorMesh(mesh));
    CHECK(mesh);
    auto desc = mesh->GetMeshDesc();
    CHECK(desc && desc->NumFaces && desc->NumNormals && desc->NumPositions && desc->NumMaterials);
    bounds.faces += desc->NumFaces;
    const F32* transform = resource->GetTransform().RawConst();
    for (int k = 0; k < 3; ++k) expectNear(transform[5 * k], 0.001);
    for (U32 i = 0; i < desc->NumPositions; ++i) {
        IFXVector3 v;
        OK(mesh->GetPosition(i, &v));
        for (int k = 0; k < 3; ++k) {
            CHECK(std::isfinite(v[k]));
            bounds.low[k] = std::fmin(bounds.low[k], v[k]);
            bounds.high[k] = std::fmax(bounds.high[k], v[k]);
        }
    }
    for (U32 i = 0; i < desc->NumNormals; ++i) {
        IFXVector3 v;
        OK(mesh->GetNormal(i, &v));
        for (int k = 0; k < 3; ++k) CHECK(std::isfinite(v[k]));
    }
    std::vector<bool> used(desc->NumMaterials);
    for (U32 i = 0; i < desc->NumFaces; ++i) {
        IFXAuthorFace p, n;
        OK(mesh->GetPositionFace(i, &p));
        OK(mesh->GetNormalFace(i, &n));
        CHECK(p.VertexA() < desc->NumPositions && p.VertexB() < desc->NumPositions && p.VertexC() < desc->NumPositions);
        CHECK(n.VertexA() < desc->NumNormals && n.VertexB() < desc->NumNormals && n.VertexC() < desc->NumNormals);
        U32 group;
        OK(mesh->GetFaceMaterial(i, &group));
        CHECK(group < desc->NumMaterials);
        used[group] = true;
    }
    for (U32 group = 0; group < desc->NumMaterials; ++group) {
        if (!used[group]) continue;
        std::swprintf(name, 64, L"Model%u_%u", unsigned(index), unsigned(group));
        auto material = lookup<IFXMaterialResource>(
            scene, IFXSceneGraph::MATERIAL, name, IID_IFXMaterialResource);
        IFXVector4 c;
        OK(material->GetDiffuse(&c));
        for (int k = 0; k < 3; ++k) CHECK(std::isfinite(c[k]));
        if (c[0] > 0.8 && c[1] < 0.2 && c[2] < 0.2) bounds.red = true;
        if (c[0] < 0.2 && c[1] < 0.2 && c[2] > 0.8) bounds.blue = true;
        ++bounds.materials;
        material->Release();
    }
    mesh->Release();
    resource->Release();
}

static void checkScene(IFXSceneGraph* scene, const std::string& name, U32 parts, U32 faces) {
    Bounds bounds;
    for (U32 i = 0; i < parts; ++i) checkModel(scene, i, bounds);
    std::printf("%s: %u models, %u triangles, %u materials, red=%d blue=%d\n",
                name.c_str(), unsigned(parts), unsigned(bounds.faces),
                unsigned(bounds.materials), bounds.red, bounds.blue);
    CHECK(bounds.faces == faces);
    if (name == "step" || name == "usda") CHECK(bounds.red && bounds.blue);

    auto view = lookup<IFXView>(scene, IFXSceneGraph::NODE, L"View", IID_IFXView);
    F32 degrees;
    OK(view->GetProjection(&degrees));
    expectNear(degrees, 45);
    // IFX applies units to the model transform, camera translation and clip
    // distances. The untransformed author positions are still in millimetres.
    const F32* camera = view->GetMatrix(0).RawConst();
    double radiusSquared = 0;
    for (int k = 0; k < 3; ++k) {
        double extent = bounds.high[k] - bounds.low[k];
        if (name == "iges") expectNear(extent, 10);
        if (name == "usdc" || name == "binary-package") expectNear(extent, 10 * (k + 1));
        radiusSquared += extent * extent / 4;
    }
    double radius = std::sqrt(radiusSquared) * 0.001;
    CHECK(radius > 0);
    expectNear(view->GetNearClip(), radius);
    expectNear(view->GetFarClip(), 5 * radius);
    for (int k = 0; k < 3; ++k) {
        double center = (bounds.low[k] + bounds.high[k]) * 0.0005;
        expectNear(camera[12 + k], center + (k == 2 ? 3 * radius : 0));
    }
    view->Release();

    auto light = lookup<IFXLightResource>(scene, IFXSceneGraph::LIGHT, L"Light", IID_IFXLightResource);
    CHECK(light->GetType() == IFXLightResource::DIRECTIONAL);
    CHECK(light->GetAttributes() & IFXLightResource::ENABLED);
    expectNear(light->GetIntensity(), 1);
    for (int k = 0; k < 3; ++k) expectNear(light->GetColor()[k], 1);
    light->Release();
    std::printf("  %.1f degree view, near/far %g/%g m, white directional light\n",
                degrees, radius, 5 * radius);
}

int main(int argc, char** argv) {
    CHECK(argc == 5);
    OK(IFXCOMInitialize());
    IFXCoreServices* core = nullptr;
    OK(IFXCreateComponent(CID_IFXCoreServices, IID_IFXCoreServices, (void**)&core));
    OK(core->Initialize(IFXPROFILE_BASE));
    IFXLoadManager* loader = nullptr;
    OK(IFXCreateComponent(CID_IFXLoadManager, IID_IFXLoadManager, (void**)&loader));
    OK(loader->Initialize(core));
    IFXReadBuffer* buffer = nullptr;
    OK(IFXCreateComponent(CID_IFXStdioReadBuffer, IID_IFXReadBuffer, (void**)&buffer));
    IFXStdio* file = nullptr;
    OK(buffer->QueryInterface(IID_IFXStdio, (void**)&file));
    std::wstring path(argv[1], argv[1] + std::strlen(argv[1]));
    OK(file->Open(path.c_str()));
    OK(loader->Load(buffer, TRUE));
    EIFXLoadState state;
    OK(loader->GetAggregateLoadState(state));
    CHECK(state == IFX_LOAD_STATE_MEDIA_LOADED);
    OK(file->Close());

    IFXSceneGraph* scene = nullptr;
    OK(core->GetSceneGraph(IID_IFXSceneGraph, (void**)&scene));
    checkScene(scene, argv[2], std::atoi(argv[3]), std::atoi(argv[4]));

    scene->Release();
    file->Release();
    buffer->Release();
    loader->Release();
    core->Release();
    OK(IFXCOMUninitialize());
}
