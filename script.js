// 0. Modo escuro: alterna e lembra a escolha do visitante
document.getElementById("botao-tema").addEventListener("click", () => {
  const raiz = document.documentElement;
  const novo = raiz.getAttribute("data-tema") === "escuro" ? "claro" : "escuro";
  raiz.setAttribute("data-tema", novo);
  try { localStorage.setItem("tema", novo); } catch (e) { /* navegador sem armazenamento: só não lembra */ }
});

// 1. Saudação conforme o horário (reaproveitada do projeto Spotify)
const hora = new Date().getHours();
document.getElementById("saudacao").textContent =
  hora >= 5 && hora < 12 ? "Bom dia!" : hora < 18 ? "Boa tarde!" : "Boa noite!";

// 2. Links úteis com busca (lógica do search.js do Spotify, sem servidor)
const listaLinks = document.getElementById("lista-links");

function mostrarLinks(itens) {
  if (!itens.length) {
    listaLinks.innerHTML = '<p class="aviso">Nenhum link encontrado.</p>';
    return;
  }
  listaLinks.innerHTML = itens
    .map(l => `<a class="link-util" href="${l.url}" target="_blank" rel="noopener">${l.nome}</a>`)
    .join("");
}

function semAcento(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

mostrarLinks(LINKS);

document.getElementById("busca-links").addEventListener("input", e => {
  const termo = semAcento(e.target.value.trim());
  mostrarLinks(LINKS.filter(l => semAcento(`${l.nome} ${l.termos || ""}`).includes(termo)));
});

// 3. WhatsApp por setor
function linkWhats(setor) {
  const texto = encodeURIComponent(`Olá, preciso falar com o setor ${setor}.`);
  return `https://wa.me/${WHATSAPP}?text=${texto}`;
}

[["whats-fiscal", "Fiscal"], ["whats-dp", "Departamento Pessoal"]].forEach(([id, setor]) => {
  const botao = document.getElementById(id);
  if (WHATSAPP) {
    botao.href = linkWhats(setor);
  } else {
    botao.removeAttribute("href");
    botao.title = "Número de WhatsApp ainda não configurado";
  }
});

// 4. Consulta de CNPJ
const campoCnpj = document.getElementById("campo-cnpj");
const erroCnpj = document.getElementById("erro-cnpj");
const resultado = document.getElementById("resultado-cnpj");

// Máscara 00.000.000/0000-00 enquanto digita
campoCnpj.addEventListener("input", () => {
  erroCnpj.textContent = "";
  const n = campoCnpj.value.replace(/\D/g, "").slice(0, 14);
  campoCnpj.value = n
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
});

// Confere os dígitos verificadores antes de consultar
function cnpjValido(n) {
  if (n.length !== 14 || /^(\d)\1+$/.test(n)) return false;
  const calc = base => {
    let soma = 0, peso = base.length - 7;
    for (const d of base) {
      soma += Number(d) * peso--;
      if (peso < 2) peso = 9;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = calc(n.slice(0, 12));
  const d2 = calc(n.slice(0, 12) + d1);
  return n.endsWith(`${d1}${d2}`);
}

// Padroniza as respostas das duas APIs num formato só
function daBrasilApi(d) {
  return {
    razao: d.razao_social,
    fantasia: d.nome_fantasia,
    situacao: d.descricao_situacao_cadastral,
    abertura: d.data_inicio_atividade,
    atividade: d.cnae_fiscal_descricao,
    cidade: `${d.municipio || ""} - ${d.uf || ""}`,
    simples: d.opcao_pelo_simples,
    mei: d.opcao_pelo_mei
  };
}

function daCnpja(d) {
  return {
    razao: d.company?.name,
    fantasia: d.alias,
    situacao: d.status?.text,
    abertura: d.founded,
    atividade: d.mainActivity?.text,
    cidade: `${d.address?.city || ""} - ${d.address?.state || ""}`,
    simples: d.company?.simples?.optant,
    mei: d.company?.simei?.optant
  };
}

async function consultarCNPJ(n) {
  try {
    const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${n}`);
    if (r.ok) return daBrasilApi(await r.json());
    if (r.status === 404) return null;
  } catch (e) { /* tenta a reserva */ }

  const r2 = await fetch(`https://open.cnpja.com/office/${n}`);
  if (r2.status === 404) return null;
  if (!r2.ok) throw new Error("falha na consulta");
  return daCnpja(await r2.json());
}

function formatarData(iso) {
  if (!iso) return "-";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function simNao(valor) {
  if (valor === true) return "Sim";
  if (valor === false) return "Não";
  return "-";
}

function mostrarResultado(html) {
  resultado.innerHTML = html;
  resultado.classList.remove("oculto");
}

document.getElementById("form-cnpj").addEventListener("submit", async e => {
  e.preventDefault();
  const n = campoCnpj.value.replace(/\D/g, "");

  if (!cnpjValido(n)) {
    erroCnpj.textContent = "CNPJ inválido. Confira os 14 números.";
    resultado.classList.add("oculto");
    return;
  }

  mostrarResultado("<p>Consultando...</p>");
  try {
    const d = await consultarCNPJ(n);
    if (!d) {
      mostrarResultado("<p>CNPJ não encontrado na base pública.</p>");
      return;
    }
    const ativa = (d.situacao || "").toUpperCase() === "ATIVA";
    mostrarResultado(`
      <h3>${d.razao || "-"}</h3>
      ${d.fantasia ? `<p>${d.fantasia}</p>` : ""}
      <dl>
        <dt>Situação</dt><dd class="${ativa ? "ativa" : "inativa"}">${d.situacao || "-"}</dd>
        <dt>Abertura</dt><dd>${formatarData(d.abertura)}</dd>
        <dt>Atividade principal</dt><dd>${d.atividade || "-"}</dd>
        <dt>Cidade</dt><dd>${d.cidade}</dd>
        <dt>Simples Nacional</dt><dd>${simNao(d.simples)}</dd>
        <dt>MEI</dt><dd>${simNao(d.mei)}</dd>
      </dl>
      <a class="botao" href="#contato">Precisa regularizar? Fale com a Condata</a>`);
  } catch (err) {
    mostrarResultado("<p>Não foi possível consultar agora. Tente novamente em instantes.</p>");
  }
});
