FROM nixos/nix:2.32.8

RUN nix-env -iA nixpkgs.python312 nixpkgs.python312Packages.pip

WORKDIR /app

COPY . .

RUN pip3 install --break-system-packages -r requirements.txt

CMD ["python3", "worker.py"]