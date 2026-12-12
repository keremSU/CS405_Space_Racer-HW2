# CS405 Project 2 — Space Racer

Gemiyle gezegene uçulan, yoldaki asteroidlerin lazerle vurulduğu 3B uzay yarışı. Three.js sürümü **tam `0.187.0`**, renderer `WebGPURenderer`, shader'lar TSL.

**GitHub:** (eklenecek)

## Çalıştırma

Node.js 22.12+ önerilir. Bu klasörde:

```sh
npm install
npm run dev
```

Terminalin verdiği localhost adresini güncel Chrome veya Edge'de aç. Başlat düğmesine veya Enter'a bas. Renderer başlatılamazsa ekranda açıklama görünür. WebGPURenderer, WebGPU yoksa kendi WebGL2 backend'ine döner; klasik WebGLRenderer kullanılmaz.

```sh
npm test
npm run build
```

`npm test` grafik kartı gerektirmeden matematiği ve oyun kurallarını sınar (çarpışma, Bézier, God mode, texture'lar, parçacıklar).

## Ayarlar

Oynanış, renk, ışık, kamera ve efekt ayarları `src/config.js` içinde. Gemi ve asteroid geometrisinin ölçüleri ile küçük animasyon değerleri, ait oldukları yerde, `src/scene.js` içinde kalır. Arayüz renkleri `src/style.css` başındaki `:root` değişkenlerinde.

## Kontroller

| Tuş | İşlev |
| --- | --- |
| WASD / oklar | Sağ-sol ve yukarı-aşağı yönlendirme |
| Shift / Ctrl | Hızı artır / azalt; hız bırakıldığında mevcut değerde kalır |
| Space | Sınırlı atış hızıyla lazer |
| C | Takip / kokpit görünümü; 1,2 saniyelik Bézier geçişi |
| G | God mode'a gir / 1,4 saniyelik Bézier dönüşü başlat |
| P | Duraklat / devam et |
| R | Sayfayı yenilemeden yeniden başlat |
| Enter | Başlangıç, duraklama ve sonuç ekranının düğmesini çalıştır |

Sekme gizlenir veya pencere odağı kaybolursa oyun duraklar, basılı tuşlar temizlenir. Devam için P veya düğme kullanılır.

God mode'da sol fare tuşunu basılı tutup sürükleyerek bakılır; WASD bakış yönünde ileri/geri ve yana, Q/E dünya ekseninde aşağı/yukarı hareket ettirir. Shift daha hızlı hareket sağlar. Bu sırada oyun, lazerler, asteroidler, efekt ömürleri ve koruma süresi donar. G ile dönüş tamamlanana kadar yarış açılmaz. God mode'a duraklatılmışken girildiyse dönüşte yine duraklatılmış kalır. P/C ve ateş God mode'da oyunu değiştirmez; R her aşamada yeniden başlatır. Dönüş animasyonu sırasında tekrar G yok sayılır. Odak kaybında serbest kamera girdileri de temizlenir; kendiliğinden hareket etmez.

Başlat veya R sonrasında 3,2 saniyelik kamera açılışı oynar. Bu sırada yarış saati, gemi ve asteroidler bekler; ardından normal uçuş başlar. P açılışı ve kamera geçişlerini de durdurur. C açılışta, duraklatmada ve sonuç ekranlarında işlemez. Uçuşta bir geçiş bitmeden C'ye tekrar basılabilir; geçiş mevcut konumdan tersine döner. God mode dönüşü iki parçalı, C¹ eklemli bir Bézier eğrisidir.

## Oyun kuralları

Gemi -Z yönünde kendiliğinden ilerler. Başlangıçtan görünen gezegen (0, 0, -6000) noktasında, yarıçapı 60 birimdir. Merkeze 90 birim yaklaşmak kazanma koşuludur. Normal hız 50; minimum 40, maksimum 80 birim/s. Düz, engelsiz uçuş normal hızda yaklaşık 118 saniye; hız sınırlarında yaklaşık 74–148 saniye sürer. Yönlendirme koridoru ±26 x, ±16 y'dir. Her şey hız × dt ile hareket eder; oyun 60 Hz ve 144 Hz'de aynı davranır.

60 asteroidin boyutu, ölçeği, rengi ve başlangıç yönü farklıdır. Dönerler; üçte biri yana doğru salınır. Tekrarlanabilir testler için başlangıç dağılımı sabit tohumla üretilir. İlk asteroid ateş etmeyi ve hasarı denemek için geminin önündedir.

Her lazer en yakın kesiştiği tek asteroidi yok eder ve bir puan kazandırır. Lazerin o karede aldığı yol bir doğru parçası olarak asteroid küresiyle test edilir; hızlı lazer asteroidin içinden atlayamaz. Gemi çarpışması asteroidin yok olması ve bir can kaybıyla sonuçlanır; puan vermez. Ardından iki saniye koruma ve yanıp sönme vardır. Patlama, 0,9 saniyede dağılıp sönen 28 parçacıktır. Lazer imhası sıcak sarı/turuncu, gemi çarpışması daha kırmızı parçacıklar üretir. Pause ve God mode parçacıkları da dondurur.

## Teknik tablosu

| Teknik | Kod (dosya / işlev) | Oyunda nerede görünür |
| --- | --- | --- |
| G1 hareket ve hız sınırları | `src/game.js` / `SpaceGame.update` | Gemi sürekli ilerler; WASD ile yön, Shift/Ctrl ile 40–80 arası hız (HUD'da Hız) |
| G2 gezegen, bitiş küresi, süre | `src/config.js`, `src/game.js` / `distance`, `update` | Gezegen baştan ileride görünür, yaklaştıkça büyür; 90 birimde kazanma ekranı |
| G3 asteroidler | `src/game.js` / `reset`, `update`; `src/scene.js` / `buildAsteroids` | 60 asteroid; farklı boyut, renk ve dönüş, üçte biri yana salınır |
| G4 lazer ve imha geri bildirimi | `src/game.js` / `update`, `destroy`; `src/collision.js` | Space ile lazer; vurulan asteroid parçacıklarla patlar, skor artar |
| G5 can ve koruma | `src/game.js` / `update`; `src/scene.js` / `sync` | Çarpışmada HUD'daki kalp azalır, gemi iki saniye yanıp söner |
| G6–G7 skor ve HUD | `src/main.js` / `updateHUD`; `index.html` / `#hud` | Sol üstte her zaman can, skor, mesafe, hız; skor sonuç ekranlarında da |
| G8 durumlar | `src/game.js`, `src/main.js`, `src/cameras/GodMode.js` | Başlangıç ekranı, P ile duraklama, G ile God mode, oyun bitti / kazanma, R ile yeniden başlatma |
| S1 scene graph | `src/scene.js` / `createShip`, `sync` | Gemi: root → wing → engine → animated-flame; motor alevleri titreşir |
| S2 Bézier kameralar | `src/cameras/bezier.js`; `src/cameras/CameraRig.js` / `update`, `toggleView` | Başlangıçta iki parçalı C¹ açılış uçuşu, uçarken takip kamerası, C ile geminin local frame'inde kokpit geçişi |
| S3 ışık | `src/scene.js` / `SceneView` | Directional yıldız ışığı ve PBR; gezegenin sağ yarısı aydınlık, sol yarısı karanlık |
| S4 God mode | `src/cameras/FreeCamera.js`; `src/cameras/GodMode.js`; `src/main.js` / `frame` | G ile oyun donar, render sürer; fare + WASD + Q/E ile serbest kamera; G ile iki parçalı C¹ Bézier dönüşü |
| T1 UV ve renk uzayı | `src/textures.js` / `createTextureSet`, `makeTexture`; `src/scene.js` / `createShip`, `createAsteroidMaterial` | Gemi panelleri ve asteroid kaya dokusu; renk haritaları sRGB, veri haritaları linear |
| T2 spherical mapping | `src/spherical.js` / `sphericalUV`, `sphericalSample`, `createPlanetMaterial` | Dönen gezegende kıta/okyanus atlası; object-space TSL UV, dikişte `fract(u + 0.5)` ile türev seçimi, dikiş çizgisi yok |
| T3 sky texture | `src/space-textures.js` / `createSpaceTextureSet`; `src/spherical.js` / `createSkyMaterial` | Arka plandaki yıldızlar ve nebula; kamerayı izleyen, içten çizilen sky sphere, depthWrite kapalı |
| T4 normal map | `src/textures.js` / `normalPixels`; `src/scene.js` | Gemi panel çizgileri ve asteroid yüzey pürüzü ışıkla değişir |
| T5 mipmaps | `src/textures.js` / `makeTexture` | Uzaktaki asteroidler ve gezegen titremeden görünür; 10 texture'da açık, gezegen atlasında 11, sky atlasında 12 seviye, trilinear filtre |
| T6 veri/emissive texture | `src/scene.js` / `createShip`, `createAsteroidMaterial`; `src/spherical.js` / `createPlanetMaterial` | Gemi, asteroid ve gezegende roughness haritaları; motor alevinde TSL ile emissive texture |
| Environment mapping | `src/graphics/Environment.js` / `createEnvironment`, `applyEnvironment` | Gemi gövdesi ve kokpit camında gökyüzü yansıması (sky atlasından PMREM) |
| Multi-pass post-processing | `src/graphics/BloomEffect.js`; `src/scene.js` / `render` | Motor alevleri, lazerler ve patlamalarda bloom: sahne pass'i, parlaklık eşiği, blur, birleştirme |
| Particle effects | `src/particles.js` / `sampleParticle`; `src/graphics/ParticleView.js` | Vurulan veya çarpışan asteroidden dışarı dağılan, küçülüp sönen 3B parçacıklar; tek `InstancedMesh` |

## Kodun okunma sırası

1. `src/config.js`: oynanış, renk, ışık, kamera ve efekt ayarları.
2. `src/collision.js`: kendi küre/segment kesişim matematiğimiz.
3. `src/game.js`: renderer'dan bağımsız durum ve kurallar.
4. `src/scene.js`: model hiyerarşisi, ışık, GPU çizimi için durum eşleme.
5. `src/textures.js`: kodla üretilen texeller, renk uzayları, normal üretimi ve filtreleme.
6. `src/space-textures.js`, `src/spherical.js`: equirectangular atlaslar, TSL UV ve dikiş düzeltmesi.
7. `src/cameras/bezier.js`: dört noktalı eğri ve hız hesabı.
8. `src/cameras/CameraRig.js`: açılış, takip ve görünüm geçişi durumları.
9. `src/cameras/FreeCamera.js`: fare açılarından bakış yönü ve hız×dt ile serbest hareket.
10. `src/cameras/GodMode.js`: oyunu dondurma, kamera durumunu saklama ve Bézier dönüşü.
11. `src/particles.js`, `src/graphics/ParticleView.js`: patlama matematiği ve paylaşılan çizim havuzu.
12. `src/graphics/Environment.js`, `src/graphics/BloomEffect.js`: çevre yansıması ve render geçişleri.
13. `src/main.js`: tuşlar, fare olayları, hız × dt ile ilerleyen ana döngü ve HUD.

## Kaynaklar, kullanım ve bireysel çalışma

Week 9 ve lab kodu yeniden kullanılmadı. Geometriler Three.js primitive'lerinden oluşturuldu; dış model, texture, font veya indirilen görsel yok. Texture'lar başlangıçta CPU üzerinde kodla üretilir ve UV üzerinden gerçek DataTexture olarak örneklenir; yüzey rengi shader içinde sabit bir desenle taklit edilmez. `three` MIT lisanslıdır; lisansı `node_modules/three/LICENSE` dosyasında bulunur.

| Varlık | Kaynak | Lisans / kullanım |
| --- | --- | --- |
| Gemi panel renk/normal/roughness | `src/textures.js` / `createTextureSet`, `normalPixels` | Bu proje için kodla üretildi; üçüncü taraf asset yok |
| Asteroid renk/normal/roughness | `src/textures.js` / `rockHeight`, `createTextureSet`, `normalPixels` | Bu proje için kodla üretildi; üçüncü taraf asset yok |
| Motor emissive | `src/textures.js` / `createTextureSet` | Bu proje için kodla üretildi; üçüncü taraf asset yok |
| Gezegen renk ve roughness | `src/space-textures.js` / `planetSurface`, `createSpaceTextureSet` | Bu proje için kodla üretildi; gerçek Dünya görüntüsü veya dış atlas yok |
| Yıldız ve nebula sky atlası | `src/space-textures.js` / `createSpaceTextureSet` | Sabit tohumla kodla üretildi; üçüncü taraf asset yok |
| Yansıma haritası | Aynı sky atlasından Three.js `PMREMGenerator` çıktısı | Yeni dış asset yok; GPU üzerinde türetilir |
| Geometriler ve favicon | `src/scene.js`, `public/favicon.svg` | Primitive ve SVG şekilleri; dış model/görsel yok |

API başvuruları: [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html), [DataTexture](https://threejs.org/docs/pages/DataTexture.html), [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html), [TSL](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language). Bu kaynaklar API başvurusudur; Week 9 yeniden kullanımı olarak sunulmaz.

Bloom blur çekirdeği Three.js'nin MIT lisanslı resmi `three/addons/tsl/display/BloomNode.js` eklentisidir. Projedeki kod sahne pass'ini, parametreleri ve son birleştirmeyi kurar; blur çekirdeğinin sıfırdan yazıldığı iddia edilmez. PMREM de Three.js'nin WebGPU sürümünden kullanılır. Parçacık konumu/ömrü ve çarpışma matematiği proje kodundadır.

Yapay zekâ kullanımı: Hata ayıklama ve öğrenme için ChatGPT kullanıldı.
