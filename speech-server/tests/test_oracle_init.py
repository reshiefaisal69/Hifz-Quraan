import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent.parent


def test_oracle_init_is_up_to_date():
    r = subprocess.run([sys.executable, "-I", str(HERE / "make_oracle_init.py"), "--check"], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr + r.stdout


def test_oracle_init_is_valid_bash_and_carries_the_server():
    script = (HERE / "deploy" / "oracle-init.sh").read_text(encoding="utf-8")
    assert subprocess.run(["bash", "-n", str(HERE / "deploy" / "oracle-init.sh")]).returncode == 0
    assert (HERE / "app.py").read_text(encoding="utf-8") in script
    assert "SPEECH_TOKEN='CHANGE_ME'" in script
    # Oracle's limit for an initialization script is 32 KB.
    assert len(script.encode()) < 32_000


def test_setup_refuses_the_placeholder_token():
    r = subprocess.run(["bash", str(HERE / "deploy" / "setup.sh")], env={"SPEECH_TOKEN": "CHANGE_ME", "PATH": "/usr/bin:/bin"}, capture_output=True, text=True)
    assert r.returncode != 0
    assert "long random value" in r.stderr
