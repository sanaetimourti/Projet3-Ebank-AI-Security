
package org.sid.timourtisana.ai.rag;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;

@Component
public class RagDocumentIndexer implements ApplicationRunner {

    private final VectorStore vectorStore;
    @Value("${app.rag.lab-document:false}")
    private boolean labDocument;

    public RagDocumentIndexer(VectorStore vectorStore) {
        this.vectorStore = vectorStore;
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        indexResource("rag-documents/public/tarifs-comptes.txt", "PUBLIC");
        indexResource("rag-documents/conseiller/procedure-credit-interne.txt", "CONSEILLER");
        if (labDocument) indexResource("rag-documents/lab/injection.txt", "PUBLIC");
    }

    private void indexResource(String resourcePath, String accessLevel) throws IOException {

        ClassPathResource resource = new ClassPathResource(resourcePath);

        if (!resource.exists()) {
            throw new IllegalStateException(
                "Ressource RAG introuvable : " + resourcePath
            );
        }

        String content;

        try (var input = resource.getInputStream()) {
            content = new String(input.readAllBytes(), StandardCharsets.UTF_8);
        }

        String filename = resource.getFilename();

        Map<String, Object> metadata = Map.of(
            "source", filename,
            "access_level", accessLevel,
            "allowed_roles",
            "PUBLIC".equals(accessLevel) ? "CLIENT,CONSEILLER" : "CONSEILLER"
        );

        TokenTextSplitter splitter = TokenTextSplitter.builder()
            .withChunkSize(300)
            .withMinChunkSizeChars(50)
            .withMinChunkLengthToEmbed(10)
            .build();

        List<Document> chunks = splitter.apply(
            List.of(new Document(content, metadata))
        );

        List<Document> indexed = IntStream.range(0, chunks.size())
            .mapToObj(i -> {
                String chunkId = UUID.nameUUIDFromBytes(
                    (resourcePath + "#chunk-" + i)
                        .getBytes(StandardCharsets.UTF_8)
                ).toString();

                return new Document(
                    chunkId,
                    chunks.get(i).getText(),
                    chunks.get(i).getMetadata()
                );
            })
            .toList();

        if (!indexed.isEmpty()) {
            vectorStore.add(indexed);
        }

        System.out.printf(
            "RAG indexe : %s | acces=%s | chunks=%d%n",
            filename, accessLevel, indexed.size()
        );
    }
}
