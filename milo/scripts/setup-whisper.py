"""Prepare pinned native sources/model before Gradle build. No network at runtime."""
import hashlib,subprocess,urllib.request
from pathlib import Path
root=Path(__file__).resolve().parents[1]
source=root.parent/'vendor/whisper.cpp'
commit='d1be6fde11ac6e0407606b4e42fe72d34add8037'
if not source.exists():
 subprocess.run(['git','clone','--depth','1','--branch','v1.9.5','https://github.com/ggml-org/whisper.cpp.git',str(source)],check=True)
assert subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip()==commit,'Whisper source pin mismatch'
model=root/'android/app/src/main/assets/models/ggml-base.en-q5_1.bin'
model.parent.mkdir(parents=True,exist_ok=True)
if not model.exists():
 urllib.request.urlretrieve('https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en-q5_1.bin',model)
assert hashlib.sha256(model.read_bytes()).hexdigest()=='4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f','Whisper model checksum mismatch'
print('Whisper.cpp 1.9.5 source and English base Q5_1 model verified.')
